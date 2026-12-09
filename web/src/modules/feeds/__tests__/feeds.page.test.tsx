// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatform } from '@/core/platform';
import { db } from '@/core/db/db';
import { setSettings } from '@/core/settings/settings';
import { feedRepo } from '../repo';
import { typedAddress } from '../routes/AddDialog';
import MainPage from '../routes/MainPage';
import { tFeeds } from '@/strings.feeds';

const view = (url = '/feeds') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <MainPage />
    </MemoryRouter>,
  );

describe('feeds page: adding made easy', () => {
  beforeEach(async () => {
    await db.table('feeds_feed').clear();
    await db.table('_settings').clear();
  });

  it('the empty page offers three suggestions; one tap subscribes', async () => {
    const user = userEvent.setup();
    view();
    const box = await screen.findByTestId('feeds-suggestions');
    const adds = within(box).getAllByRole('button', { name: /abonnieren/ });
    expect(adds).toHaveLength(3);
    await user.click(screen.getByTestId('feeds-catalog-add-tagesschau'));
    await waitFor(async () => expect(await feedRepo.active().count()).toBe(1));
    const [feed] = await feedRepo.active().toArray();
    expect(feed).toMatchObject({
      title: 'tagesschau.de',
      category: tFeeds.catalog.categories.news,
      url: 'https://www.tagesschau.de/index~rss2.xml',
    });
  });

  it('the site in a row menu is the stored web address, otherwise the feed host', async () => {
    await feedRepo.create({
      title: 'Importiert',
      url: 'https://feed.example.org/rss.xml',
      category: '',
      siteUrl: 'ms-settings:network-status',
    });
    await feedRepo.create({
      title: 'Mit Seite',
      url: 'https://other.example.org/rss.xml',
      category: '',
      siteUrl: 'https://other.example.org/',
    });
    const openUrl = vi.spyOn(getPlatform().app, 'openUrl').mockResolvedValue(undefined);
    const user = userEvent.setup();
    view();
    await screen.findByRole('button', { name: tFeeds.headlines.open('Importiert') });
    expect(screen.queryByRole('link', { name: /Importiert/ })).toBeNull();
    for (const title of ['Importiert', 'Mit Seite']) {
      await user.click(screen.getByRole('button', { name: tFeeds.rowMenu(title) }));
      await user.click(screen.getByRole('menuitem', { name: tFeeds.headlines.website }));
    }
    expect(openUrl).toHaveBeenNthCalledWith(1, 'https://feed.example.org/');
    expect(openUrl).toHaveBeenNthCalledWith(2, 'https://other.example.org/');
  });

  it('the add dialog searches the catalogue and marks what is subscribed', async () => {
    await feedRepo.create({
      title: 'heise online',
      url: 'https://www.heise.de/rss/heise-atom.xml',
      category: '',
    });
    const user = userEvent.setup();
    view('/feeds?new=1');
    const field = await screen.findByRole('searchbox', { name: tFeeds.find.query });
    await user.type(field, 'heise');
    expect(await screen.findByTestId('feeds-catalog-added-heise')).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, 'gibtesnicht');
    expect(await screen.findByTestId('feeds-catalog-none')).toBeInTheDocument();
  });

  it('a shared address opens the dialog with it and goes on to the form', async () => {
    const user = userEvent.setup();
    view(`/feeds?add=${encodeURIComponent('https://blog.example.org/')}`);
    await user.click(await screen.findByRole('button', { name: tFeeds.find.addAddress }));
    expect(await screen.findByRole('textbox', { name: tFeeds.fields.url })).toHaveValue(
      'https://blog.example.org/',
    );
  });

  it('a quick double tap subscribes once', async () => {
    const user = userEvent.setup();
    view();
    const add = await screen.findByTestId('feeds-catalog-add-tagesschau');
    await user.dblClick(add);
    await waitFor(async () => expect(await feedRepo.active().count()).toBe(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(await feedRepo.active().count()).toBe(1);
  });

  it('a feed removed after a one-tap subscribe can be subscribed again', async () => {
    const user = userEvent.setup();
    view();
    await user.click(await screen.findByTestId('feeds-catalog-add-tagesschau'));
    await waitFor(async () => expect(await feedRepo.active().count()).toBe(1));
    const [feed] = await feedRepo.active().toArray();
    await feedRepo.remove(feed!.id);
    await user.click(await screen.findByTestId('feeds-catalog-add-tagesschau'));
    await waitFor(async () => expect(await feedRepo.active().count()).toBe(1));
  });

  it('with grouping off, the tile keeps its group for the kind word and the edit form', async () => {
    await setSettings('module.feeds', { grouped: false });
    await feedRepo.create({
      title: 'Kochen am Sonntag',
      url: 'https://kochen.example.org/atom.xml',
      category: 'Podcasts',
    });
    const user = userEvent.setup();
    view();
    const tile = await screen.findByTestId('feeds-tile');
    expect(within(tile).getByText(tFeeds.kinds.podcast)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: tFeeds.rowMenu('Kochen am Sonntag') }));
    await user.click(screen.getByRole('menuitem', { name: tFeeds.edit }));
    expect(await screen.findByRole('combobox', { name: tFeeds.fields.category })).toHaveValue(
      'Podcasts',
    );
  });

  it('reads an address only where it ends in a top-level domain', () => {
    expect(typedAddress('heise.de')).toBe('https://heise.de/');
    expect(typedAddress('u.s.')).toBeUndefined();
    expect(typedAddress('192.168.1.20/rss')).toBe('https://192.168.1.20/rss');
    expect(typedAddress('wetter morgen')).toBeUndefined();
  });
});
