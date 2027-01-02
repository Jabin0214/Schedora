import { describe, expect, it } from 'vitest';
import { emailTenant, phoneTenant } from './contactTenant';

const contact = (tenant: string | null, phone: string, email = '', hasLeft = false) => ({ tenant, phone, email, hasLeft });

describe('whose contact it is', () => {
  const contacts = [
    contact('Ann', '021 000 001 / 021 000 002', 'Ann@example.com'),
    contact('Bob', '021 000 002'),
    contact(null, '021 000 003'),
    contact('Gone', '021 000 001', 'gone@example.com', true),
  ];

  it('names everyone who shares a number, but nobody who has left', () => {
    expect(['021000001', '021000002'].map(dial => phoneTenant(contacts, dial))).toEqual(['Ann', 'Ann, Bob']);
    expect(emailTenant(contacts, 'ann@EXAMPLE.com')).toBe('Ann');
    expect(emailTenant(contacts, 'gone@example.com')).toBe('');
  });

  it('says nothing when it is not known', () => {
    expect(phoneTenant(contacts, '021000003')).toBe('');
  });
});
