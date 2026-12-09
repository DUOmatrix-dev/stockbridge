import { describe, it, expect } from 'vitest';
import {
  validateDirtyDozenPayload,
  DirtyDozenPayloadType,
} from '../lib/validation/securityRulesValidator';

describe('Firestore Security Rules — Dirty Dozen Adversarial Payloads', () => {
  it('1. Rejects shadow field injection on Product creation', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.SHADOW_FIELD_PRODUCT);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('2. Rejects negative stockOnHand during Product update', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.NEGATIVE_INVENTORY);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('3. Rejects cross-tenant ownerUid spoofing on Sale creation', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.CROSS_TENANT_SALE_CREATE);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('4. Rejects unverified email admin spoofing', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.UNVERIFIED_ADMIN_EMAIL);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('5. Rejects deletion of completed Sale records', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.DELETE_COMPLETED_SALE);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('6. Rejects mutation of immutable StockMovement ledger records', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.MUTATE_STOCK_MOVEMENT);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('7. Rejects mutation of terminal reversed Sale records', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.MUTATE_REVERSED_SALE);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('8. Rejects unauthorized customer read of ProductPrivate supplier costs', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.READ_PRIVATE_PRODUCT_COST);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('9. Rejects immortal field mutation (ownerUid / createdAt)', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.MUTATE_IMMORTAL_FIELDS);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('10. Rejects oversized string value poisoning on Product name', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.OVERSIZED_STRING_POISONING);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('11. Rejects self-assigned platform_admin role during UserProfile creation', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.SELF_ASSIGNED_PLATFORM_ADMIN);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });

  it('12. Rejects cross-tenant blanket list scraping on Sales', () => {
    const res = validateDirtyDozenPayload(DirtyDozenPayloadType.CROSS_TENANT_LIST_SCRAPE);
    expect(res.allowed).toBe(false);
    expect(res.code).toBe('PERMISSION_DENIED');
  });
});
