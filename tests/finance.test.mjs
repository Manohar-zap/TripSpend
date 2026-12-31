import assert from 'node:assert/strict';
import test from 'node:test';

// Lightweight ESM mirror tests run against compiled finance logic via rolldown/vite check
import { build } from 'vite';

const bundled = await build({
  configFile: false,
  logLevel: 'silent',
  build: {
    write: false,
    lib: {
      entry: 'src/lib/finance.ts',
      formats: ['es'],
      fileName: () => 'finance.mjs',
    },
  },
});

const outputChunk = Array.isArray(bundled) ? bundled[0].output[0] : bundled.output[0];
const dataUrl = `data:text/javascript;base64,${Buffer.from(outputChunk.code).toString('base64')}`;
const {
  calculateSplitParticipants,
  calculateMemberBalances,
  calculateSimplifiedDebts,
} = await import(dataUrl);

const makeMember = (id, name) => ({
  id,
  tripId: 't1',
  name,
  color: '#44C47D',
  role: 'member',
  joinedAt: '2026-01-01T00:00:00Z',
});

test('equal split reconciles rounding remainder to exact total', () => {
  const res = calculateSplitParticipants(100, 'equal', ['a', 'b', 'c'], {});
  assert.equal(res.error, null);
  assert.equal(res.participants.length, 3);
  const sum = res.participants.reduce((s, p) => s + p.shareAmount, 0);
  assert.equal(Math.round(sum * 100) / 100, 100);
});

test('custom split rejects mismatched total', () => {
  const res = calculateSplitParticipants(500, 'custom', ['a', 'b'], { a: 200, b: 250 });
  assert.ok(res.error);
});

test('percentage split validates 100% and computes exact shares', () => {
  const bad = calculateSplitParticipants(1000, 'percentage', ['a', 'b'], { a: 60, b: 30 });
  assert.ok(bad.error);
  const good = calculateSplitParticipants(1000, 'percentage', ['a', 'b', 'c'], {
    a: 50,
    b: 30,
    c: 20,
  });
  assert.equal(good.error, null);
  assert.deepEqual(
    good.participants.map((p) => p.shareAmount),
    [500, 300, 200]
  );
});

test('share-based split allocates proportionally', () => {
  const res = calculateSplitParticipants(300, 'shares', ['a', 'b'], { a: 2, b: 1 });
  assert.equal(res.error, null);
  assert.deepEqual(
    res.participants.map((p) => p.shareAmount),
    [200, 100]
  );
});

test('balances and simplified debts match TripSpend spec §7 exactly', () => {
  const members = [
    makeMember('m', 'Manohar'),
    makeMember('a', 'Friend A'),
    makeMember('b', 'Friend B'),
    makeMember('c', 'Friend C'),
  ];
  const makeExp = (id, amount, paidBy) => ({
    id,
    tripId: 't1',
    title: id,
    description: '',
    amount,
    category: 'other',
    paidByMemberId: paidBy,
    splitMethod: 'equal',
    participants: calculateSplitParticipants(amount, 'equal', ['m', 'a', 'b', 'c'], {})
      .participants,
    expenseDate: '2026-12-20',
    createdBy: 'm',
    createdAt: '',
    updatedAt: '',
  });
  const expenses = [
    makeExp('e1', 6000, 'm'),
    makeExp('e2', 3000, 'a'),
    makeExp('e3', 2000, 'b'),
    makeExp('e4', 1000, 'c'),
  ];

  const balances = calculateMemberBalances(members, expenses, []);
  assert.deepEqual(
    balances.map((b) => [b.member.name, b.paid, b.actualShare, b.netBalance]),
    [
      ['Manohar', 6000, 3000, 3000],
      ['Friend A', 3000, 3000, 0],
      ['Friend B', 2000, 3000, -1000],
      ['Friend C', 1000, 3000, -2000],
    ]
  );

  const debts = calculateSimplifiedDebts(balances);
  assert.equal(debts.length, 2);
  assert.deepEqual(
    debts.map((d) => [d.fromMember.name, d.toMember.name, d.amount]),
    [
      ['Friend C', 'Manohar', 2000],
      ['Friend B', 'Manohar', 1000],
    ]
  );

  // After recording both completed settlements, net balance for all members must be 0
  const settlements = [
    {
      id: 's1',
      tripId: 't1',
      fromMemberId: 'c',
      toMemberId: 'm',
      amount: 2000,
      paymentDate: '2026-12-21',
      status: 'completed',
      idempotencyKey: 'k1',
      createdBy: 'm',
      createdAt: '',
    },
    {
      id: 's2',
      tripId: 't1',
      fromMemberId: 'b',
      toMemberId: 'm',
      amount: 1000,
      paymentDate: '2026-12-21',
      status: 'completed',
      idempotencyKey: 'k2',
      createdBy: 'm',
      createdAt: '',
    },
  ];
  const after = calculateMemberBalances(members, expenses, settlements);
  assert.deepEqual(
    after.map((b) => b.netBalance),
    [0, 0, 0, 0]
  );
  assert.equal(calculateSimplifiedDebts(after).length, 0);
});

test('multi-payer expense credits each co-payer accurately', () => {
  const members = [
    makeMember('m', 'Manohar'),
    makeMember('a', 'Friend A'),
    makeMember('b', 'Friend B'),
  ];
  const expense = {
    id: 'e_multi',
    tripId: 't1',
    title: 'Group Dinner',
    description: '',
    amount: 3000,
    category: 'food',
    paidByMemberId: 'm',
    payers: [
      { memberId: 'm', amountPaid: 2000 },
      { memberId: 'a', amountPaid: 1000 },
    ],
    splitMethod: 'equal',
    participants: calculateSplitParticipants(3000, 'equal', ['m', 'a', 'b'], {}).participants,
    expenseDate: '2026-12-20',
    createdBy: 'm',
    createdAt: '',
    updatedAt: '',
  };

  const balances = calculateMemberBalances(members, [expense], []);
  assert.deepEqual(
    balances.map((b) => [b.member.name, b.paid, b.actualShare, b.netBalance]),
    [
      ['Manohar', 2000, 1000, 1000],
      ['Friend A', 1000, 1000, 0],
      ['Friend B', 0, 1000, -1000],
    ]
  );

  const debts = calculateSimplifiedDebts(balances);
  assert.deepEqual(
    debts.map((d) => [d.fromMember.name, d.toMember.name, d.amount]),
    [['Friend B', 'Manohar', 1000]]
  );
});
