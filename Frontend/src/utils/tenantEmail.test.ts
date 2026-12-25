import { describe, expect, it } from 'vitest';
import { InspectionType } from '../types/api';
import { buildMailtoLink, buildTenantEmail, getTenantEmails } from './tenantEmail';

const now = new Date(2027, 0, 5, 12, 0);
const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute).toISOString();

describe('getTenantEmails', () => {
  it('splits, drops repeats and skips text that is not an email', () => {
    expect(getTenantEmails([
      { email: 'a@example.com; b@example.com' },
      { email: 'A@example.com' },
      { email: '' },
      { email: 'n/a' },
    ])).toEqual(['a@example.com', 'b@example.com']);
  });
});

describe('buildTenantEmail', () => {
  it('confirms a time that is still ahead', () => {
    const email = buildTenantEmail(
      { propertyAddress: '1 Test Road', scheduledAt: at(12, 14, 30), type: InspectionType.Routine }, now);

    expect(email.subject).toBe('Routine inspection: 1 Test Road');
    expect(email.body).toContain('a routine inspection at 1 Test Road on Tuesday 12 January 2027 at 2:30 pm.');
  });

  it.each([undefined, at(4, 10)])('asks for times when the task has no time ahead (%s)', scheduledAt => {
    const { body } = buildTenantEmail({ propertyAddress: '1 Test Road', scheduledAt, type: InspectionType.MoveOut }, now);

    expect(body).toContain('arrange a move-out inspection at 1 Test Road.');
    expect(body).toContain('days and times that suit you');
    expect(body).not.toContain('2027');
  });

  it.each([
    [InspectionType.MoveIn, 'move-in inspection'],
    [InspectionType.MoveOut, 'move-out inspection'],
    [InspectionType.Routine, 'routine inspection'],
    [InspectionType.Other, 'visit'],
    // Types added on the Config page, such as Appliance and Viewing.
    [4, 'visit'],
    [5, 'visit'],
    [99, 'visit'],
    [undefined, 'visit'],
  ])('writes an email for task type %s', (type, visit) => {
    const { subject, body } = buildTenantEmail(
      { propertyAddress: '1 Test Road', type: type as InspectionType | undefined }, now);

    expect(subject.toLowerCase()).toBe(`${visit}: 1 test road`);
    expect(body).toContain(`arrange a ${visit} at 1 Test Road.`);
  });

  it('gives only the day while the time is not agreed (saved as midnight)', () => {
    const { body } = buildTenantEmail({ propertyAddress: '1 Test Road', scheduledAt: at(12, 0), type: InspectionType.MoveOut }, now);

    expect(body).toContain('on Tuesday 12 January 2027.');
    expect(body).toContain('a time that suits you on that day');
    expect(body).not.toContain('12:00');
  });

  it('never includes the task notes', () => {
    const task = { propertyAddress: '1 Test Road', type: InspectionType.Other, notes: 'key in lockbox 1234' };

    expect(JSON.stringify(buildTenantEmail(task, now))).not.toContain('1234');
  });
});

describe('buildMailtoLink', () => {
  it('keeps special characters and line breaks inside their own field', () => {
    const link = buildMailtoLink(['a+b@example.com', 'c@example.com'], '1/2 A & B Road', 'Hi\n50% ?');

    expect(link).toBe('mailto:a%2Bb@example.com,c@example.com?subject=1%2F2%20A%20%26%20B%20Road&body=Hi%0D%0A50%25%20%3F');
  });
});
