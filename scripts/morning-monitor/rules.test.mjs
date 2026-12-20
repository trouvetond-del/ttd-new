import test from 'node:test';
import assert from 'node:assert/strict';
import { parisDate, expectedKinds, slotResult, completePosts, DAILY_POSTS, DAILY_ARTICLES, WEEKLY_ARTICLES } from './rules.mjs';
test('Paris date respects winter and summer local day', () => {
  assert.equal(parisDate(new Date('2026-11-04T23:30:00Z')), '2026-11-05');
  assert.equal(parisDate(new Date('2026-07-04T22:30:00Z')), '2026-07-05');
});
test('six weekly posts are expected and no video while videos are paused', () => {
  const week = Array.from({length:7}, (_, i) => expectedKinds(`2026-11-${String(i+2).padStart(2,'0')}`));
  assert.equal(week.flat().filter(k=>k.startsWith('article')).length, 6);
  assert.equal(week.flat().filter(k=>k.startsWith('video')).length, 0);
  assert.deepEqual(expectedKinds('2026-11-04'), ['article_client']);
  assert.deepEqual(expectedKinds('2026-11-08'), []);
});
test('SEO/GEO target is four articles a day', () => {
  assert.equal(DAILY_ARTICLES, 4); assert.equal(WEEKLY_ARTICLES, 28);
  const base = {requests:5,unquoted:0,drafts:0,calcRequests:0,calcQuoted:0,studioPublished:6,studioExpected:6};
  assert.match(priorities({...base,articles:7}).list.join(' '), /objectif 28/);
  assert.doesNotMatch(priorities({...base,articles:28}).list.join(' '), /SEO\/GEO publiés/);
});
test('missing and incomplete rows are never all-clear', () => {
  assert.equal(slotResult([], 'video_client').status, 'warning');
  assert.equal(slotResult([{kind:'video_client',status:'published',published_at:'2026-11-04'}], 'video_client').status,'warning');
});
test('only complete recorded publications pass', () => {
  assert.equal(slotResult([{kind:'video_client',video_url:'https://example.org/v.mp4',status:'published',published_at:'2026-11-04',fb_post_id:'fb',ig_media_id:'ig'}], 'video_client').status,'ok');
});
import { priorities } from './rules.mjs';
test('failed checks come first, then quote requests without any quote', () => {
  const p = priorities({requests:5,unquoted:2,drafts:1,calcRequests:0,calcQuoted:0,articles:28,studioPublished:6,studioExpected:6},[{name:'Page /'}]).list;
  assert.match(p[0], /Réparer/); assert.match(p[1], /^2 demande/); assert.match(p[2], /^1 demande\(s\) inachevée/);
});
test('missing data is listed as unknown, never invented', () => {
  const r = priorities({requests:3,unquoted:0,drafts:0,calcRequests:0,calcQuoted:0,articles:null,studioPublished:null,studioExpected:8});
  assert.deepEqual(r.unknown, ['articles','studioPublished']);
});
test('four Studio posts a day are expected from 20 December 2026', () => {
  assert.equal(DAILY_POSTS, 4);
  assert.deepEqual(expectedKinds('2026-12-20'), ['article_client', 'article_mover', 'article_client', 'article_client']);
  assert.equal(expectedKinds('2026-12-19').length, 1);
  const ok = { kind:'article_client', status:'published', body:'x', image_urls:['u'], published_at:'2026-12-20T08:00:00Z', fb_post_id:'1', ig_media_id:'2' };
  assert.equal(completePosts([ok, { ...ok, kind:'article_mover' }, { ...ok, status:'failed' }, { ...ok, ig_media_id:null }]), 2);
});
