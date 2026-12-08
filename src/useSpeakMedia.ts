import { useEffect, useRef, useState } from 'react';

type Take = { stop: () => Promise<Blob | undefined> };
function record(
  stream: MediaStream,
  kinds: string[],
  rates: MediaRecorderOptions,
): Take {
  const mimeType = kinds.find((mime) => MediaRecorder.isTypeSupported(mime));
  const recorder = new MediaRecorder(stream, { ...rates, mimeType });
  const chunks: Blob[] = [];
  const finished = new Promise<Blob | undefined>((resolve) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = () =>
      resolve(
        chunks.length
          ? new Blob(chunks, { type: recorder.mimeType })
          : undefined,
      );
    recorder.onerror = () => resolve(undefined);
  });
  recorder.start();
  return {
    stop() {
      if (recorder.state !== 'inactive') recorder.stop();
      return finished;
    },
  };
}

export default function useSpeakMedia() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const source = useRef<MediaStream | null>(null);
  const takes = useRef<{ video: Take; audio?: Take } | null>(null);
  const active = useRef(false);
  const request = useRef(0);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      ++request.current;
      void takes.current?.video.stop();
      void takes.current?.audio?.stop();
      source.current?.getTracks().forEach((track) => track.stop());
      source.current = null;
    };
  }, []);

  async function enable() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        'Trình duyệt này chưa hỗ trợ ghi hình. Bạn vẫn có thể luyện với đồng hồ.',
      );
      return;
    }
    const ticket = ++request.current;
    setRequesting(true);
    setError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (!active.current || ticket !== request.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      source.current?.getTracks().forEach((track) => track.stop());
      source.current = media;
      setStream(media);
    } catch {
      if (active.current && ticket === request.current)
        setError(
          'Chưa mở được camera và mic. Kiểm tra quyền trên trình duyệt hoặc luyện với đồng hồ.',
        );
    } finally {
      if (active.current && ticket === request.current) setRequesting(false);
    }
  }

  function start() {
    if (!source.current || takes.current) return;
    try {
      const video = record(
        source.current,
        ['video/webm;codecs=vp8,opus', 'video/mp4'],
        { videoBitsPerSecond: 900000 },
      );
      takes.current = { video };
      const tracks = source.current.getAudioTracks();
      if (tracks.length) {
        try {
          takes.current.audio = record(
            new MediaStream(tracks),
            ['audio/webm;codecs=opus', 'audio/mp4'],
            { audioBitsPerSecond: 32000 },
          );
        } catch {
          setError(
            'Video vẫn được ghi. Bạn có thể nhập bản chép lời để gửi AI.',
          );
        }
      }
      setRecording(true);
    } catch {
      setError('Không bắt đầu được ghi hình. Đồng hồ luyện tập vẫn chạy.');
    }
  }

  async function finish() {
    const current = takes.current;
    takes.current = null;
    const result = Promise.all([current?.video.stop(), current?.audio?.stop()]);
    ++request.current;
    source.current?.getTracks().forEach((track) => track.stop());
    source.current = null;
    setStream(null);
    setRecording(false);
    setRequesting(false);
    const [video, audio] = await result;
    return { video, audio };
  }

  return { stream, requesting, recording, error, enable, start, finish };
}
