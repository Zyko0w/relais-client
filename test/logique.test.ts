// Périodes et texte envoyé : la logique qui ne dépend pas du téléphone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildBody, buildSubject } from '../src/exportText';
import { filterByPeriod, formatDate, PERIODS, periodLabel, periodStart, relativeTime } from '../src/periods';
import type { Item, PeriodState } from '../src/types';

const at = (h: number, m = 0): number => new Date(2026, 5, 15, h, m).getTime();
const now = at(14, 30);
const period = (key: PeriodState['key'], customValue = 0, customUnit: PeriodState['customUnit'] = 'h'): PeriodState => ({ key, customValue, customUnit });
const item = (more: Partial<Item>): Item => ({ id: 'x', receivedAt: now, addedAt: now, source: 'sms', images: [], ...more });

test('début de chaque période', () => {
  assert.equal(periodStart(period('15m'), now), at(14, 15));
  assert.equal(periodStart(period('3h'), now), at(11, 30));
  assert.equal(periodStart(period('today'), now), at(0));
  assert.equal(periodStart(period('all'), now), 0);
  assert.equal(periodStart(period('custom', 90, 'min'), now), at(13));
  assert.equal(periodStart(period('custom', 0), now), 0);
  assert.equal(periodStart(period('custom', -5), now), 0);
  for (const p of PERIODS) assert.ok(periodLabel(period(p.key, 2)), p.key);
});

test('seuls les messages de la période sont gardés', () => {
  const items = [item({ id: 'récent', receivedAt: Date.now() - 1000 }), item({ id: 'ancien', receivedAt: Date.now() - 2 * 3600_000 })];
  assert.deepEqual(filterByPeriod(items, period('1h')).map((i) => i.id), ['récent']);
  assert.equal(filterByPeriod(items, period('all')).length, 2);
});

test('dates lisibles', () => {
  assert.equal(formatDate(at(9, 5)), '15/06/2026 09:05');
  assert.equal(relativeTime(now - 30_000, now), "à l'instant");
  assert.equal(relativeTime(at(14), now), 'il y a 30 min');
  assert.equal(relativeTime(at(11), now), 'il y a 3 h');
  assert.equal(relativeTime(now + 5000, now), "à l'instant");
});

test('le message envoyé est dans l’ordre et signale les images illisibles', () => {
  const image = { id: 'i', uri: 'file:///i.jpg' };
  const items = [
    item({ sender: 'Bob', receivedAt: at(12), text: '  deuxième ', images: [{ ...image, ocrStatus: 'done', ocrText: 'Facture 42' }, { ...image, ocrStatus: 'error' }] }),
    item({ sender: 'Ana', receivedAt: at(10), text: 'premier' })
  ];
  const body = buildBody(items, { includeMessageText: true, includeOcrText: true, periodText: "aujourd'hui" });
  assert.match(body, /^Transfert de 2 message\(s\) – aujourd'hui\nClient\(s\) : Ana, Bob\n/);
  assert.ok(body.indexOf('premier') < body.indexOf('deuxième'));
  assert.match(body, /Texte extrait de image 1 :\nFacture 42/);
  assert.match(body, /image 2 : \(échec de l'extraction\)/);
  assert.deepEqual(items.map((i) => i.sender), ['Bob', 'Ana'], 'la liste d’origine ne bouge pas');

  const short = buildBody(items, { includeMessageText: false, includeOcrText: false, periodText: '' });
  assert.ok(!short.includes('premier') && !short.includes('Facture'));
  assert.match(short, /2 image\(s\) jointe\(s\)/);
});

test('objet du mail', () => {
  const items = [item({ sender: 'Ana', receivedAt: at(9) }), item({ sender: 'Ana', receivedAt: at(10) })];
  assert.equal(buildSubject('{client} – {nombre} – {date}', items), 'Ana – 2 – 15/06/2026 10:00');
  assert.match(buildSubject('{client}', []), /^client$/);
});
