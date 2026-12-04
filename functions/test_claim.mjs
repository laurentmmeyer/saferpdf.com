// Self-check for claimAnonymousLicense, run from functions/: firebase emulators:exec --only auth,firestore,functions --project demo-saferpdf "node test_claim.mjs" (needs a firebase.json pointing at this folder)
import assert from "assert";
import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator, signInAnonymously, signInWithCredential, GoogleAuthProvider, signOut } from "firebase/auth";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "firebase/functions";
import { initializeApp as adminInit } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const app = initializeApp({ apiKey: "fake", projectId: "demo-saferpdf" });
const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
const fns = getFunctions(app); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
const claim = httpsCallable(fns, "claimAnonymousLicense");
adminInit({ projectId: "demo-saferpdf" }); const db = getFirestore();
const google = sub => GoogleAuthProvider.credential(JSON.stringify({ sub, email: sub + "@gmail.com", email_verified: true }));
const lic = { mode: "payment", productDescription: "Personal - Lifetime" };

// guest buys, then signs into existing Google account: licence moves
const g1 = (await signInAnonymously(auth)).user; await db.doc(`customers/${g1.uid}`).set(lic);
const tok1 = await g1.getIdToken(true);
const u1 = (await signInWithCredential(auth, google("alice"))).user;
assert.deepEqual((await claim({ anonToken: tok1 })).data, { claimed: true });
assert.equal((await db.doc(`customers/${u1.uid}`).get()).get("productDescription"), "Personal - Lifetime");
assert.equal((await db.doc(`customers/${g1.uid}`).get()).exists, false);
// same guest token cannot hand the licence to a second account
await signOut(auth); const u2 = (await signInWithCredential(auth, google("bob"))).user;
assert.deepEqual((await claim({ anonToken: tok1 })).data, { claimed: false });
assert.equal((await db.doc(`customers/${u2.uid}`).get()).exists, false);
// garbage token / Google token posing as guest rejected
await assert.rejects(claim({ anonToken: "nope" }), /bad token/i);
await assert.rejects(claim({ anonToken: await u2.getIdToken() }), /bad token/i);
// never overwrite an account that already has a licence
await signOut(auth); const g4 = (await signInAnonymously(auth)).user; await db.doc(`customers/${g4.uid}`).set({ mode: "subscription" });
const tok4 = await g4.getIdToken(); await signInWithCredential(auth, google("alice"));
assert.deepEqual((await claim({ anonToken: tok4 })).data, { claimed: false });
assert.equal((await db.doc(`customers/${u1.uid}`).get()).get("mode"), "payment");
// guest without purchase: nothing happens
await signOut(auth); const g3 = (await signInAnonymously(auth)).user; const tok3 = await g3.getIdToken();
await signOut(auth); await signInWithCredential(auth, google("bob"));
assert.deepEqual((await claim({ anonToken: tok3 })).data, { claimed: false });
console.log("ok");
process.exit(0);
