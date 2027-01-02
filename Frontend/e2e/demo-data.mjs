// Fills the trial site of scripts/demo.sh through the API. Every name, address and number is made up.
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import utc from 'dayjs/plugin/utc.js';

dayjs.extend(utc);
dayjs.extend(timezone);

const { E2E_BASE_URL: site, E2E_USERNAME: username, E2E_PASSWORD: password } = process.env;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(site ?? '')) throw new Error('Only for the trial site on this computer.');

const today = dayjs().tz('Pacific/Auckland');
const day = offset => today.add(offset, 'day').format('YYYY-MM-DD');
const at = (offset, time) => dayjs.tz(`${day(offset)} ${time}`, 'Pacific/Auckland').toISOString();

let token = '';
async function call(method, path, body) {
  const isForm = body instanceof FormData;
  const response = await fetch(`${site}/api/${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(!isForm && { 'Content-Type': 'application/json' }) },
    body: isForm || body === undefined ? body : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} answered ${response.status}: ${text}`);
  return text ? JSON.parse(text) : undefined;
}
const upload = (path, name, content) => {
  const form = new FormData();
  form.append('file', new Blob([content]), name);
  return call('POST', path, form);
};

({ token } = await call('POST', 'auth/login', { username, password }));

// ── Properties: five buildings with five or more units each, and five houses ──

const buildings = [
  { streetAddress: '10 Example Street', suburb: 'Sampleton', name: 'Example Tower', paymentReferenceCode: 'EX10', managerName: 'Morgan Sample', managerPhone: '09 000 0010', managerEmail: 'manager@example.com', bodyCorporateNumber: '000010', coldWater: 'Included in the body corporate levy', hotWater: 'Central gas, billed each month by the building', power: 'Own meter, tenant chooses the company', internet: 'Fibre in every unit', accessNotes: 'Visitors call the unit from the front door. Lift needs a tag after 6 pm.' },
  { streetAddress: '25 Placeholder Road', suburb: 'Sampleton', name: 'Placeholder Apartments', paymentReferenceCode: 'PL25', managerName: 'Riley Specimen', managerPhone: '09 000 0025', coldWater: 'Own meter', hotWater: 'Electric cylinder in the unit', power: 'Own meter', internet: 'Fibre, box in the hallway cupboard' },
  { streetAddress: '3 Specimen Lane', suburb: 'Mockville', name: 'The Specimen', paymentReferenceCode: 'SP3', hotWater: 'Central gas', power: 'Embedded network, tenant signs up with the building', notes: 'Moving in only on weekdays, book the lift.' },
  { streetAddress: '48 Mockup Avenue', suburb: 'Mockville', accessNotes: 'Key safe at the side gate' },
  // Hardly anything known yet.
  { streetAddress: '7 Template Terrace', suburb: 'Draftsbury' },
].map(building => ({ ...building, source: 'Made-up trial data', verifiedOn: day(-20) }));

const units = [
  ...['2A', '2B', '5C', '11A', '12F'].map(unit => ({ unit, building: 0 })),
  ...['1', '2', '3', '14', '15'].map(unit => ({ unit, building: 1 })),
  ...['101', '102', '203', '204', '305'].map(unit => ({ unit, building: 2 })),
  ...['A', 'B', 'C', 'D', 'E'].map(unit => ({ unit, building: 3 })),
  ...['1', '2', '3', '4', 'P7'].map(unit => ({ unit, building: 4 })),
  ...['16 Example Crescent', '9 Sample Grove', '31 Placeholder Rise', '5 Specimen Way', '62 Mockup Drive'].map(house => ({ house })),
].map((entry, index) => ({
  ...entry,
  index,
  address: entry.house ? `${entry.house}, Sampleton` : `${entry.unit}/${buildings[entry.building].streetAddress}, ${buildings[entry.building].suburb}`,
  isActive: index !== 9 && index !== 19,
}));

for (const unit of units) {
  const owner = Math.floor(unit.index / 3) + 1;
  const { id } = await call('POST', 'properties', {
    address: unit.address, ownerName: `Sample Owner ${owner}`, isActive: unit.isActive,
    billingPolicy: owner % 3 === 0 ? 'SixMonthFree' : 'ThreeMonthToggle',
    propertyCondition: unit.index % 7 === 0 ? 'Small mark on the living room wall, recorded at move-in.' : '',
  });
  unit.id = id;
}

// ── Room details and tenancies, through the import ──

const isIncomplete = index => [13, 22, 23, 28].includes(index);
const propertyDetails = units.filter(({ index }) => !isIncomplete(index)).map(({ index, unit, building, address }) => ({
  propertyAddress: address,
  ...(unit && { buildingStreetAddress: buildings[building].streetAddress, unitNumber: unit }),
  unitType: unit === 'P7' ? 'Carpark' : 'Room',
  ...(unit !== 'P7' && {
    dwellingType: unit ? 'Apartment' : 'House', bedrooms: unit ? 1 + index % 2 : 3, maxPersons: unit ? 2 + index % 3 : 6,
    doorKeys: '2 front door keys', letterbox: unit ? `Box ${unit}, 1 key` : 'At the gate, no key', chattels: 'Oven\nFridge\nWashing machine\nHeat pump',
    ...(unit && index % 2 === 0 && { accessTag: '2 tags' }),
    ...(index % 4 === 0 && { carpark: `Space ${20 + index}`, carparkRemote: '1 remote' }),
  }),
  ...(index === 3 && { utilityOverrides: 'Hot water: electric cylinder in the unit' }),
  source: 'Made-up trial data', verifiedOn: day(-20),
}));

const tenancies = [];
const addTenancy = ({ address, index }, endsIn, more = {}) => tenancies.push({
  propertyAddress: address, tenantNames: `Sample Tenant ${index + 1}`, startDate: day(endsIn - 364), endDate: day(endsIn), weeks: 52,
  weeklyRent: 450 + index * 10, bond: (450 + index * 10) * 4, rentInAdvance: (450 + index * 10) * 2, status: 'Active', source: 'Made-up trial data', ...more,
});
const endings = { 0: 7, 1: 20, 2: 45, 3: 30, 5: 75, 6: 89, 7: -3, 10: -15 };
const answers = { 1: 'Waiting', 2: 'Renewing', 5: 'NotRenewing' };
for (const unit of units) {
  const { index } = unit;
  if (isIncomplete(index) || index === 24) continue;
  if (index === 25) {
    // A house let in two parts.
    addTenancy(unit, 60, { subUnit: 'Unit 1', tenantNames: 'Sample Tenant 26, Sample Flatmate 26' });
    addTenancy(unit, 210, { subUnit: 'Unit 2', tenantNames: 'Sample Tenant 31' });
  } else if (index === 11) {
    // The next tenant has signed, and the present one has not left yet.
    addTenancy(unit, 5, { renewalStatus: 'NotRenewing' });
    addTenancy(unit, 373, { startDate: day(9), tenantNames: 'Sample Tenant 32' });
  } else if (index === 16) {
    // Renewed, and nobody has recorded the new tenancy.
    addTenancy(unit, -10, { status: 'Renewed', renewalStatus: 'Renewing' });
  } else if (!unit.isActive) addTenancy(unit, -60, { status: 'Ended' });
  else addTenancy(unit, endings[index] ?? 110 + index * 7, { renewalStatus: answers[index] ?? 'NotAsked' });
  if (index % 5 === 0 && unit.isActive) addTenancy(unit, (endings[index] ?? 110 + index * 7) - 365, { tenantNames: `Former Tenant ${index + 1}`, subUnit: index === 25 ? 'Unit 1' : undefined, status: index === 5 ? 'Renewed' : 'Ended' });
}
// Known only in part.
tenancies.push({ propertyAddress: units[13].address, tenantNames: 'Sample Tenant 14', status: 'Active' });
tenancies.push({ propertyAddress: units[22].address, endDate: day(30), status: 'Active' });

const records = [
  { category: 'Rules', title: 'Keys', body: '# Lending keys\n\n- Write down **who** has the key and since when\n- Ask for it back after two days\n\n| Key | Kept in |\n| --- | --- |\n| Spare | Cabinet A |\n| Master | Safe |' },
  { category: 'Payment', title: 'Payment references', body: 'Use the unit number followed by the code of the building.' },
  { category: 'Notes', title: 'After a storm', body: 'Call the managers of all buildings with a flat roof.' },
  { category: 'Rules', title: 'Smoke alarms', body: 'Test every alarm at each inspection and write the result in the report.\n\n- Battery alarms: take a spare battery\n- Wired alarms: tell the manager **before** testing' },
  { category: 'Notes', title: 'Repairs outside office hours', body: 'Sample Plumbing, 09 000 0100\n\nSample Electrical, 09 000 0200' },
  { buildingStreetAddress: buildings[1].streetAddress, category: 'Access', title: 'Key safe', body: 'In the bin room. Ask the manager for the code.' },
  { buildingStreetAddress: buildings[2].streetAddress, category: 'Rules', title: 'Balconies', body: 'No drying racks on the street side.' },
  { buildingStreetAddress: buildings[0].streetAddress, category: 'Rules', title: 'Moving in and out', body: 'Book the lift **two days** ahead with the manager.\n\n1. Weekdays only\n2. Between 9 am and 4 pm' },
  { buildingStreetAddress: buildings[0].streetAddress, category: 'Access', title: 'Visitor parking', body: 'Two spaces next to the ramp, at most two hours.' },
  { propertyAddress: propertyDetails[0].propertyAddress, category: 'Condition', title: 'Balcony door', body: 'Sticks in winter. Lift it a little while closing.' },
  { propertyAddress: propertyDetails[0].propertyAddress, category: 'Notes', title: 'Before the next visit', body: 'Look at the shower seal again.' },
].map((record, index) => ({ ...record, sourceKey: `demo-${index}`, source: 'Made-up trial data', verifiedOn: day(-20) }));
const documents = [
  { buildingStreetAddress: buildings[0].streetAddress, kind: 'Rules', title: 'House rules 2026', path: 'Buildings/Example Tower/House rules #2026.pdf' },
  { propertyAddress: propertyDetails[0].propertyAddress, kind: 'Tenancy', title: 'Agreement 2026', path: 'Agreements/2A Example Street/租约 2026.pdf', documentDate: day(-300) },
  { propertyAddress: propertyDetails[0].propertyAddress, kind: 'Bond', title: 'Bond receipt', path: 'Agreements/2A Example Street/Bond receipt.pdf', documentDate: day(-298) },
  { propertyAddress: propertyDetails[0].propertyAddress, kind: 'Report', title: 'Condition report at move-in', path: 'Agreements/2A Example Street/Condition report.pdf', documentDate: day(-297) },
  { buildingStreetAddress: buildings[0].streetAddress, kind: 'Other', title: 'Lift booking form', path: 'Buildings/Example Tower/Lift booking form.pdf' },
  { buildingStreetAddress: buildings[2].streetAddress, kind: 'Rules', title: 'House rules 2025', path: 'Buildings/The Specimen/House rules 2025.pdf' },
].map(document => ({ ...document, source: 'Made-up trial data' }));
const result = await upload('property-hub/import', 'demo.json', JSON.stringify({ version: 1, generatedOn: day(0), buildings, propertyDetails, tenancies, records, documents }));
if (result.problems.length || result.conflicts.length) throw new Error(`The trial data does not fit: ${JSON.stringify([result.problems, result.conflicts])}`);

// ── Tenant contacts, past inspections and open tasks ──

const contacts = units.filter(({ isActive, index }) => isActive && index !== 23 && index !== 24);
const contactRow = (address, number, name) => `"${address}","${name}","021 000 ${100 + number}","tenant${number}@example.com",""`;
await upload('tenantcontacts/import', 'demo.csv', [
  'Property Address Full,Tenant Full Name,Tenant Group Phone 1,Tenant Group Email,Tenant Group Lease Date Ended',
  // For some, nobody knows whose number it is.
  ...contacts.map(({ address, index }) => contactRow(address, index + 1, index % 8 === 4 ? '' : `Sample Tenant ${index + 1}`)),
  contactRow(units[11].address, 32, 'Sample Tenant 32'),
  contactRow(units[25].address, 31, 'Sample Tenant 31'),
].join('\r\n'));

for (const { id, index, isActive } of units) {
  if (index % 6 === 5) continue; // Never inspected.
  const { id: taskId } = await call('POST', 'inspectiontasks', { propertyId: isActive ? id : units[0].id, type: index % 4 === 0 ? 0 : 2, isBillable: index % 2 === 0, notes: 'Clean and tidy. Smoke alarms checked.' });
  await call('POST', `inspectiontasks/${taskId}/complete`, { executionDate: at(-20 - index * 4, '10:30'), ...(index % 5 === 0 && { parkingFee: 6.5 }) });
}

const addTask = (index, values) => call('POST', 'inspectiontasks', { propertyId: units[index].id, type: 2, isBillable: index % 2 === 0, ...values });
await addTask(2, { scheduledAt: at(0, '11:00') });
await addTask(3, { scheduledAt: at(0, '14:30'), notes: 'Check the shower seal' });
await addTask(6, { scheduledAt: at(1, '10:00') });
await addTask(11, { scheduledAt: at(5, '15:00'), type: 1 });
await addTask(12, { scheduledAt: at(6, '09:30') });
await addTask(16, { notes: 'Tenant asked for a morning' });
await addTask(17, { waitUntil: day(12), notes: 'Tenant is away' });

console.log(`Made-up data is ready: ${buildings.length} buildings, ${units.length} properties, ${tenancies.length} tenancies, ${records.length} notes and rules.`);
