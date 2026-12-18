/**
 * アリエスへの話しかけに付ける写真・ファイルを選ぶ（＋ボタンのメニューから使う）。
 * どれも Expo Go に入っている部品（expo-image-picker / expo-document-picker / expo-file-system）なので、開発用ビルドはいらない。
 */
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import {
  type AttachmentInfo,
  type AttachmentPayload,
  attachmentProblem,
  base64Bytes,
  MAX_ATTACHMENTS,
  mimeTypeFor,
  sniffImageType,
} from '@/lib/attachments';
import { newId } from '@/lib/events';

export type PendingAttachment = { id: string; info: AttachmentInfo; data: string; size: number };

/** 写真は軽くしてから送る（0〜1。小さいほど軽い）。文字が読める程度は残す */
const PHOTO_QUALITY = 0.6;

export function useAttachments() {
  const [items, setItems] = useState<PendingAttachment[]>([]);

  /** 選んだものを1つずつ確かめて足す。だめなものは理由を出す */
  const add = useCallback((found: Omit<PendingAttachment, 'id'>[]) => {
    setItems((prev) => {
      const next = [...prev];
      const problems: string[] = [];
      for (const f of found) {
        const problem = attachmentProblem({ name: f.info.name, mimeType: f.info.mimeType, size: f.size }, next.map((x) => x.size));
        if (problem) problems.push(problem);
        else next.push({ ...f, id: newId() });
      }
      if (problems.length) setTimeout(() => Alert.alert('添付できませんでした', [...new Set(problems)].join('\n')), 0);
      return next;
    });
  }, []);

  const fromImages = useCallback(
    (assets: ImagePicker.ImagePickerAsset[]) => {
      add(
        assets.flatMap((a, i) => {
          if (!a.base64) return [];
          const mimeType = sniffImageType(a.base64) ?? mimeTypeFor(a.fileName ?? '', a.mimeType);
          const ext = mimeType === 'image/png' ? 'png' : 'jpg';
          const name = a.fileName?.replace(/\.(heic|heif)$/i, '.jpg') || `写真${i + 1}.${ext}`;
          return [{ info: { kind: 'image' as const, name, mimeType, uri: a.uri }, data: a.base64, size: base64Bytes(a.base64) }];
        }),
      );
    },
    [add],
  );

  /** カメラで撮って付ける */
  const takePhoto = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('カメラを使えません', '設定アプリで、このアプリ（Expo Go）にカメラの使用を許可してください');
      return;
    }
    const r = await ImagePicker.launchCameraAsync({ quality: PHOTO_QUALITY, base64: true });
    if (!r.canceled) fromImages(r.assets);
  }, [fromImages]);

  /** 写真アプリから選んで付ける（いくつか同時に選べる） */
  const pickPhotos = useCallback(async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, MAX_ATTACHMENTS - items.length),
      quality: PHOTO_QUALITY,
      base64: true,
    });
    if (!r.canceled) fromImages(r.assets);
  }, [fromImages, items.length]);

  /** ファイル（PDF・テキストなど）を選んで付ける */
  const pickFiles = useCallback(async () => {
    const r = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*', 'text/*', 'application/json'],
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (r.canceled) return;
    const found: Omit<PendingAttachment, 'id'>[] = [];
    for (const a of r.assets) {
      const mimeType = mimeTypeFor(a.name, a.mimeType);
      try {
        // 大きすぎるものは、読み込む前に断る（メモリを使いすぎないように）
        const size = a.size ?? 0;
        const data = attachmentProblem({ name: a.name, mimeType, size }, []) ? '' : await new File(a.uri).base64();
        const kind = mimeType.startsWith('image/') ? ('image' as const) : ('file' as const);
        found.push({
          info: { kind, name: a.name, mimeType, ...(kind === 'image' ? { uri: a.uri } : {}) },
          data,
          size: data ? base64Bytes(data) : size,
        });
      } catch (e) {
        console.warn('ファイルを読めませんでした', e);
        Alert.alert('ファイルを読めませんでした', a.name);
      }
    }
    add(found);
  }, [add]);

  const remove = useCallback((id: string) => setItems((prev) => prev.filter((x) => x.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);

  const payload = (): AttachmentPayload[] => items.map((x) => ({ name: x.info.name, mimeType: x.info.mimeType, data: x.data }));

  return { items, takePhoto, pickPhotos, pickFiles, remove, clear, payload };
}
