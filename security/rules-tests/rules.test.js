import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import {
  ref,
  uploadBytes
} from 'firebase/storage';

const projectId = 'demo-bazar360-security';
let testEnv;

beforeAll(async () => {
  const [firestoreRules, storageRules] = await Promise.all([
    readFile(new URL('../../firestore.rules', import.meta.url), 'utf8'),
    readFile(new URL('../../storage.rules', import.meta.url), 'utf8')
  ]);

  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: firestoreRules, host: '127.0.0.1', port: 8080 },
    storage: { rules: storageRules, host: '127.0.0.1', port: 9199 }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv?.cleanup();
});

const signedIn = (uid, claims = {}) => testEnv.authenticatedContext(uid, claims);
const anonymous = () => testEnv.unauthenticatedContext();

describe('Firestore baseline access', () => {
  it('allows public reads of an existing listing', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'listings', 'public-car'), {
        title: 'Public car', price: 100, dealerId: 'private'
      });
    });

    await assertSucceeds(getDoc(doc(anonymous().firestore(), 'listings', 'public-car')));
  });

  it('denies anonymous reads of private user profiles', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users', 'buyer-a'), { displayName: 'Buyer A' });
    });

    await assertFails(getDoc(doc(anonymous().firestore(), 'users', 'buyer-a')));
  });

  it('allows a user to read their own private profile', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users', 'buyer-a'), { displayName: 'Buyer A' });
    });

    await assertSucceeds(getDoc(doc(signedIn('buyer-a').firestore(), 'users', 'buyer-a')));
  });
});

describe('Known Firestore authorization gaps (expected failures)', () => {
  // These tests are deliberately marked as expected failures. They document current
  // vulnerabilities without making the initial CI baseline permanently red.

  it.fails('prevents a user from assigning themselves an administrator role', async () => {
    await assertFails(setDoc(doc(signedIn('self-promoted').firestore(), 'users', 'self-promoted'), {
      displayName: 'Self promoted', role: 'admin'
    }));
  });

  it.fails('prevents a showroom owner from transferring a listing to another showroom by direct update', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'dealers', 'showroom-a'), {
        name: 'Showroom A', ownerUid: 'owner-a', description: 'A'
      });
      await setDoc(doc(context.firestore(), 'listings', 'car-a'), {
        title: 'Car A', price: 100, dealerId: 'showroom-a', assignedSalesRepId: 'owner-a'
      });
    });

    await assertFails(updateDoc(doc(signedIn('owner-a').firestore(), 'listings', 'car-a'), {
      dealerId: 'showroom-b'
    }));
  });

  it.fails('prevents a signed-in user from creating an audit log', async () => {
    await assertFails(setDoc(doc(signedIn('attacker').firestore(), 'auditLogs', 'forged'), {
      actorUid: 'attacker', action: 'admin_approved_listing'
    }));
  });

  it.fails('prevents a signed-in user from creating a notification for another user', async () => {
    await assertFails(setDoc(doc(signedIn('attacker').firestore(), 'notifications', 'forged'), {
      userId: 'victim', title: 'Fake alert', body: 'Forged notification'
    }));
  });

  it.fails('requires authentication and ownership for service booking creation', async () => {
    await assertFails(setDoc(doc(anonymous().firestore(), 'service_bookings', 'forged'), {
      userName: 'Guest', userPhone: '03001234567', serviceId: 'inspection',
      serviceTitle: 'Inspection', userId: 'victim'
    }));
  });
});

describe('Firebase Storage upload boundaries', () => {
  it('allows an owner to upload their own profile image', async () => {
    const image = new Uint8Array([137, 80, 78, 71]);
    await assertSucceeds(uploadBytes(
      ref(signedIn('buyer-a').storage(), 'profile-photos/buyer-a/avatar.png'),
      image,
      { contentType: 'image/png' }
    ));
  });

  it.fails('prevents an unrelated signed-in user from uploading a showroom logo', async () => {
    const image = new Uint8Array([137, 80, 78, 71]);
    await assertFails(uploadBytes(
      ref(signedIn('attacker').storage(), 'showroom-logos/showroom-a/logo.png'),
      image,
      { contentType: 'image/png' }
    ));
  });
});
