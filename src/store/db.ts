import { createStore, del, get, set } from "idb-keyval";
import type { GameRecord, QSet, Settings } from "../game/types";
import { DEFAULT_SETTINGS } from "../game/types";

const store = createStore("mon-hoot", "kv");

export interface ImageMeta {
  id: string;
  name: string;
  type: string;
  size: number;
  addedAt: number;
}

export const db = {
  async sets(): Promise<QSet[]> {
    return (await get<QSet[]>("sets", store)) ?? [];
  },
  saveSets: (s: QSet[]) => set("sets", s, store),

  async games(): Promise<GameRecord[]> {
    return (await get<GameRecord[]>("games", store)) ?? [];
  },
  saveGames: (g: GameRecord[]) => set("games", g, store),

  async settings(): Promise<Settings> {
    return { ...DEFAULT_SETTINGS, ...((await get<Partial<Settings>>("settings", store)) ?? {}) };
  },
  saveSettings: (s: Settings) => set("settings", s, store),

  async images(): Promise<ImageMeta[]> {
    return (await get<ImageMeta[]>("images", store)) ?? [];
  },
  async addImage(file: File): Promise<ImageMeta> {
    const meta: ImageMeta = { id: crypto.randomUUID(), name: file.name, type: file.type, size: file.size, addedAt: Date.now() };
    await set(`img:${meta.id}`, file, store);
    await set("images", [...(await db.images()), meta], store);
    return meta;
  },
  imageBlob: (id: string) => get<Blob>(`img:${id}`, store),
  async removeImage(id: string) {
    await del(`img:${id}`, store);
    await set("images", (await db.images()).filter((m) => m.id !== id), store);
  },
};
