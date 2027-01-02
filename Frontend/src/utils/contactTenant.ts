import type { TenantContact } from '../types/api';
import { getTenantEmails } from './tenantEmail';
import { getTenantPhones } from './tenantPhone';

type Contact = Pick<TenantContact, 'phone' | 'email' | 'tenant' | 'hasLeft'>;

const names = (contacts: Contact[]) =>
  Array.from(new Set(contacts.filter(contact => !contact.hasLeft && contact.tenant).map(contact => contact.tenant))).join(', ');

/** Whose number this is, by the saved contacts; empty when that is not known. */
export const phoneTenant = (contacts: Contact[], dial: string): string =>
  names(contacts.filter(contact => getTenantPhones([contact]).some(phone => phone.dial === dial)));

/** Whose email address this is, by the saved contacts; empty when that is not known. */
export const emailTenant = (contacts: Contact[], email: string): string =>
  names(contacts.filter(contact => getTenantEmails([contact]).some(own => own.toLowerCase() === email.toLowerCase())));
