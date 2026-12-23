'use client';

import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

const EVERY = 160;
/** Wide enough to read a code held at arm's length, small enough for an old phone. */
const WIDTH = 480;
const SAME_AGAIN = 3_000;

/** Reads QR codes from the camera into `onCode`. Give `video` to the element it shows in. The same code held up is read once. */
export function useScanner(on: boolean, onCode: (code: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState('');
  const handler = useRef(onCode);
  useEffect(() => { handler.current = onCode; }, [onCode]);
  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const last = { code: '', at: 0 };
    const look = () => {
      if (stopped) return;
      const from = video.current;
      if (from && from.readyState >= 2 && context) {
        canvas.width = WIDTH;
        canvas.height = Math.round((from.videoHeight / from.videoWidth) * WIDTH);
        context.drawImage(from, 0, 0, canvas.width, canvas.height);
        const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(data, width, height, { inversionAttempts: 'dontInvert' })?.data;
        if (found) {
          if (found !== last.code || Date.now() - last.at > SAME_AGAIN) handler.current(found);
          last.code = found;
          last.at = Date.now();
        }
      }
      timer = setTimeout(look, EVERY);
    };
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop());
        video.current.srcObject = stream;
        await video.current.play();
        setProblem('');
        look();
      } catch (error) {
        if (!stopped) setProblem((error as Error).name === 'NotAllowedError' ? 'Allow the camera for this site in your browser’s settings, or find people by name.' : 'The camera would not start. Find people by name instead.');
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [on]);
  return { video, problem };
}
