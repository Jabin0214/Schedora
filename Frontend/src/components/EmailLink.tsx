import React from 'react';
import { buildEmailLink } from '../utils/tenantEmail';

/** An email address to click; the text as it is when it holds none. */
export const EmailLink: React.FC<{ email: string }> = ({ email }) => {
  const href = buildEmailLink(email);
  return href ? <a href={href}>{email}</a> : <>{email}</>;
};
