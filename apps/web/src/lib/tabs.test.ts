import { expect, it } from 'vitest';
import { activeTab } from './tabs.js';

it('keeps the owning tab lit on sub pages', () => {
  expect(activeTab('/')).toBe('/');
  expect(activeTab('/catalog/itm_1')).toBe('/catalog');
  expect(activeTab('/hubs')).toBe('/catalog');
  expect(activeTab('/hubs/place-korea')).toBe('/catalog');
  expect(activeTab('/reservations/rsv_1')).toBe('/inbox');
  expect(activeTab('/requests/req_1/payment')).toBe('/inbox');
  expect(activeTab('/owner/neg_1/counter')).toBe('/inbox');
  expect(activeTab('/rental/classic')).toBe('/rental');
  expect(activeTab('/listings/new')).toBe('/listings');
  expect(activeTab('/center/board/3')).toBe('/center');
});

it('lights no tab on header-only screens', () => {
  for (const path of ['/hub', '/me', '/notifications', '/about', '/entry'])
    expect(activeTab(path)).toBeNull();
});
