import { useEffect, useState } from 'react';
import { EVENTS } from '../content';
import { cloud } from '../cloud/index.js';
import { mergeEvents } from './merge.js';

let docs = [];
let loading;
const listeners = new Set();
const current = () => mergeEvents(EVENTS, docs).filter((e) => !e.cancelled);

function load() {
  if (!cloud || loading) return;
  loading = cloud
    .events()
    .then((d) => {
      docs = d;
      listeners.forEach((fn) => fn());
    })
    .catch(() => {
      loading = null;
    });
}

export function useEvents() {
  const [list, setList] = useState(current);
  useEffect(() => {
    const update = () => setList(current());
    listeners.add(update);
    load();
    return () => listeners.delete(update);
  }, []);
  return list;
}
