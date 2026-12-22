/**
 * The offer of the pass „Einmal durchgehen“ (planner day room 3, hand-off 03 „The offer“) and what the page remembers
 * for it in `_meta`: what was dismissed here, and what he has seen („known“, the base of „Neu dazugekommen“).
 */
import { useEffect, useEffectEvent, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate } from 'react-router';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { today } from '@/core/time/now';
import {
  leftKeys,
  listedKeys,
  offered,
  PASS_DISMISSED_KEY,
  PASS_DRAFT_KEY,
  PASS_KNOWN_KEY,
  readKeys,
} from '../../pass';
import type { useBoard } from '../../useBoard';

export function usePassOffer(data: ReturnType<typeof useBoard>, dayClosed: boolean) {
  const navigate = useNavigate();
  const location = useLocation();
  const board = data?.board;
  const dismissed = useLiveQuery(
    async () => readKeys(await getMeta<unknown>(PASS_DISMISSED_KEY)) ?? [],
    [],
  );
  /** Whether a pass is under way on this device. */
  const draft = useLiveQuery(
    async () => (await getMeta<unknown>(PASS_DRAFT_KEY)) !== undefined,
    [],
  );
  // Five or more things from before not dismissed, the setting on.
  const passOn =
    !dayClosed &&
    !!board &&
    !!data &&
    dismissed !== undefined &&
    offered(board, data.settings, dismissed);
  const toPass = useRef(false);
  const openPass = () => {
    toPass.current = true;
    void navigate('/planner?pass=1', { state: { passFrom: location.search } });
  };
  // ✕ of the offer: the keys that counted are dismissed, and what is listed now is „known“ (nothing new until later).
  const dismissPass = () => {
    if (!board) return;
    void setMeta(PASS_DISMISSED_KEY, leftKeys(board)).then(() =>
      setMeta(PASS_KNOWN_KEY, listedKeys(board, today())),
    );
  };
  // Leaving the planner page while no offer stands and no pass is under way: what he saw is „known“ (the base of
  // „Neu dazugekommen“). Never on the way into the pass, never while an offer or a draft stands.
  const leave = useEffectEvent(() => {
    // Into the pass by any way (⋯, the offer, back/forward): never at its start.
    const intoPass = new URLSearchParams(window.location.search).get('pass') === '1';
    if (!toPass.current && !intoPass && !passOn && draft === false && board)
      void setMeta(PASS_KNOWN_KEY, listedKeys(board, today()));
  });
  useEffect(() => () => leave(), []);
  return { passOn, openPass, dismissPass };
}
