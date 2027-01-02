import React from 'react';
import { Button } from 'antd';
import { MessageOutlined, PhoneOutlined } from '@ant-design/icons';
import type { TenantContact } from '../types/api';
import { getTenantPhones } from '../utils/tenantPhone';

/** Every phone number of these contacts, each to call or to text. */
export const TenantPhoneLinks: React.FC<{ contacts: Pick<TenantContact, 'phone'>[] }> = ({ contacts }) => (
  <>
    {getTenantPhones(contacts).map(phone => (
      <div className="property-contact-line" key={phone.dial}>
        <a href={`tel:${phone.dial}`}><PhoneOutlined /> {phone.label}</a>
        <Button size="small" type="text" icon={<MessageOutlined />} href={`sms:${phone.dial}`} aria-label={`Text ${phone.label}`} />
      </div>
    ))}
  </>
);
