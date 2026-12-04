import { GoogleAuthProvider, linkWithPopup, signInWithCredential } from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "./firebase-setup";

// Wrap any sign-in so a licence bought as a guest (anonymous uid) follows the user to the
// account they sign into. Apple Pay hides the real email, so restoreSubscription can't find
// those purchases by email; this moves them by proving ownership of the guest uid instead.
export default async function keepGuestPurchase(signIn) {
  await auth.authStateReady();
  const guest = auth.currentUser?.isAnonymous ? auth.currentUser : null;
  const anonToken = guest && (await guest.getIdToken(true));
  const res = await signIn();
  if (anonToken && auth.currentUser && auth.currentUser.uid !== guest.uid)
    await httpsCallable(getFunctions(), "claimAnonymousLicense")({ anonToken })
      .catch((err) => console.error("[keepGuestPurchase] claim failed", err));
  return res;
}

// Link Google to the guest uid; if that Google account already exists, sign into it instead.
export const linkOrSignInWithGoogle = (user) =>
  linkWithPopup(user, new GoogleAuthProvider()).catch((e) =>
    e.code === "auth/credential-already-in-use"
      ? signInWithCredential(auth, GoogleAuthProvider.credentialFromError(e))
      : Promise.reject(e));
