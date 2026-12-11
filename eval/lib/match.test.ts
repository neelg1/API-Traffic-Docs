import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { endpointsMatch, percent, routeRequest, scoreEndpoints, type Endpoint } from './match.ts';

const ep = (method: string, path: string): Endpoint => ({ method, path });

describe('endpointsMatch', () => {
  it('ignores parameter names', () => {
    assert.equal(endpointsMatch(ep('GET', '/users/{id}'), ep('GET', '/users/{userId}')), true);
  });

  it('needs the same method', () => {
    assert.equal(endpointsMatch(ep('GET', '/users'), ep('POST', '/users')), false);
  });

  it('never matches a concrete segment to a parameter', () => {
    assert.equal(endpointsMatch(ep('GET', '/users/42'), ep('GET', '/users/{id}')), false);
  });

  it('treats a trailing slash as a difference', () => {
    assert.equal(endpointsMatch(ep('GET', '/items'), ep('GET', '/items/')), false);
    assert.equal(endpointsMatch(ep('GET', '/items/'), ep('GET', '/items/')), true);
  });
});

describe('routeRequest', () => {
  const real = [ep('GET', '/users/{id}'), ep('GET', '/users/me'), ep('DELETE', '/users/{id}'), ep('GET', '/items/')];

  it('finds the template a concrete request is an instance of', () => {
    assert.equal(routeRequest(ep('GET', '/users/42'), real), real[0]);
    assert.equal(routeRequest(ep('DELETE', '/users/42'), real), real[2]);
  });

  it('prefers literal segments over parameters', () => {
    assert.equal(routeRequest(ep('GET', '/users/me'), real), real[1]);
  });

  it('returns undefined when nothing matches', () => {
    assert.equal(routeRequest(ep('GET', '/users/42/posts'), real), undefined);
    assert.equal(routeRequest(ep('GET', '/items'), real), undefined);
    assert.equal(routeRequest(ep('GET', '/users/'), real), undefined);
  });
});

describe('scoreEndpoints', () => {
  it('pairs one-to-one, so duplicates count against precision', () => {
    const real = [ep('GET', '/users/{id}'), ep('GET', '/users/')];
    const score = scoreEndpoints([ep('GET', '/users/{userId}'), ep('GET', '/users/{id}'), ep('GET', '/users/7')], real, real);
    assert.deepEqual(score.matched, [{ generated: ep('GET', '/users/{userId}'), real: real[0] }]);
    assert.deepEqual(score.unmatchedGenerated, [ep('GET', '/users/{id}'), ep('GET', '/users/7')]);
    assert.deepEqual(score.missed, [real[1]]);
  });

  it('counts recall only over exercised endpoints', () => {
    const real = [ep('GET', '/a'), ep('GET', '/b'), ep('GET', '/c')];
    const score = scoreEndpoints([ep('GET', '/a')], real, [real[0], real[1]] as Endpoint[]);
    assert.deepEqual(score.missed, [real[1]]);
    assert.equal(score.exercisedCount, 2);
    assert.equal(score.realCount, 3);
  });
});

describe('percent', () => {
  it('truncates instead of rounding up', () => {
    assert.equal(percent(2, 3), '66.6%');
    assert.equal(percent(14, 23), '60.8%');
  });

  it('is exact where floating point would drift', () => {
    assert.equal(percent(57, 100), '57.0%');
    assert.equal(percent(29, 100), '29.0%');
  });

  it('handles an empty denominator', () => {
    assert.equal(percent(0, 0), 'n/a');
  });
});
