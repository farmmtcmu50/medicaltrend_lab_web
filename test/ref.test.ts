import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanCampaign, cleanRef, refLabel, resolveSource, sourceLabel, type Visit } from '../shared/ref.ts';

const HOST = 'lab.medicaltrend.stream';
const visit = (search: string, more: Partial<Visit> = {}) =>
  resolveSource({ search, host: HOST, referrer: '', savedAd: null, saved: null, ...more });
const FB = { ref: 'facebook', campaign: 'MT Web Booking - 3 Posts' };

test('tagged ad link: source and campaign', () => {
  assert.deepEqual(visit('?utm_source=facebook&utm_campaign=MT+Web+Booking+-+3+Posts&fbclid=SECRET'), { ...FB, ad: true });
  assert.equal(visit('?utm_source=FB').ref, 'facebook');
  assert.equal(visit('?utm_source=Line+OA').ref, 'line-oa');
});

test('no tags: earlier behaviour is kept', () => {
  assert.deepEqual(visit(''), { ref: 'direct', campaign: null, ad: false });
  assert.equal(visit('', { referrer: 'https://www.google.com/' }).ref, 'ext:google.com');
  assert.equal(visit('', { referrer: `https://${HOST}/std`, saved: 'line-oa' }).ref, 'line-oa');
  assert.equal(visit('?ref=main-nav', { referrer: `https://${HOST}/` }).ref, 'main-nav');
});

test('click ids name the platform and their value is dropped', () => {
  const fb = visit('?fbclid=SECRET123');
  assert.deepEqual(fb, { ref: 'ext:facebook.com', campaign: null, ad: true });
  assert.equal(visit('?fbclid=x', { referrer: 'https://l.instagram.com/' }).ref, 'ext:instagram.com');
  const g = visit('?gclid=SECRET123');
  assert.equal(g.ref, 'google-ads');
  assert.ok(!JSON.stringify([fb, g]).includes('SECRET'));
});

test('the ad survives moving between our own pages, a new outside link replaces it', () => {
  for (const s of ['', '?ref=main-nav', '?ref=corporate', '?ref=en-health-check&lang=en']) {
    assert.deepEqual(visit(s, { savedAd: FB, referrer: `https://${HOST}/` }), { ...FB, ad: true });
  }
  assert.deepEqual(visit('?ref=line-oa', { savedAd: FB }), { ref: 'line-oa', campaign: null, ad: false });
  assert.equal(visit('?utm_source=google&utm_campaign=b', { savedAd: FB }).campaign, 'b');
});

test('cleaning', () => {
  assert.equal(cleanCampaign('  ปีใหม่ 2570\n<b> '), 'ปีใหม่ 2570 b');
  assert.equal(cleanCampaign('{{campaign.name}}'), null);
  assert.equal(cleanCampaign('a@b.co'), null);
  assert.equal(cleanCampaign('ก'.repeat(200))!.length, 80);
  assert.equal(cleanCampaign(5), null);
  assert.equal(cleanRef('<script>'), null);
  assert.equal(cleanRef('ext:lm.facebook.com'), 'ext:facebook.com');
  assert.equal(cleanRef('ext:notfacebook.com'), 'ext:notfacebook.com');
  assert.equal(refLabel('ext:m.facebook.com'), 'จากเว็บ facebook.com');
  assert.match(sourceLabel('facebook', 'X'), /แคมเปญ X$/);
});
