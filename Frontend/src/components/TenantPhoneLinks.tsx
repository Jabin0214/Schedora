import React from 'react';
import { Button } from 'antd';
import { MessageOutlined, PhoneOutlined } from '@ant-design/icons';
import type { TenantContact } from '../types/api';
import { phoneTenant } from '../utils/contactTenant';
import { getTenantPhones } from '../utils/tenantPhone';

/** Every phone number of these contacts, each to call or to text, with whose it is unless the page says that itself. */
export const TenantPhoneLinks: React.FC<{ contacts: TenantContact[]; hideNames?: boolean }> = ({ contacts, hideNames }) => (
  <>
    {getTenantPhones(contacts).map(phone => (
      <div className="property-contact-line" key={phone.dial}>
        <a href={`tel:${phone.dial}`}><PhoneOutlined /> {phone.label}</a>
        {!hideNames && phoneTenant(contacts, phone.dial) && <span className="due-meta">{phoneTenant(contacts, phone.dial)}</span>}
        <Button size="small" type="text" icon={<MessageOutlined />} href={`sms:${phone.dial}`} aria-label={`Text ${phone.label}`} />
      </div>
    ))}
  </>
);
