"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { grabVideoFrame } from "@/lib/capture";
import { mapCoverPoint } from "@/lib/loupe";

type CameraInfo = {
  deviceId: string;
  label: string;
};

type CameraStageProps = {
  disabled?: boolean;
  onCapture: (dataUrl: string) => void;
};

export function CameraStage({ disabled = false, onCapture }: CameraStageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameras, setCameras] = useState<CameraInfo[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [live, setLive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [loupe, setLoupe] = useState<{ x: number; y: number } | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setLive(false);
  }, []);

  const refreshCameras = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    const next = devices
      .filter((device) => device.kind === "videoinput")
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Camera ${index + 1}`,
      }));
    setCameras(next);
    setSelectedId((current) => current || next[0]?.deviceId || "");
  }, []);

  const startCamera = useCallback(
    async (deviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        const message = "This browser cannot open a camera. Upload a photo instead.";
        setCameraError(message);
        return;
      }

      setStarting(true);
      setCameraError(null);
      stopCamera();

      try {
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: deviceId
            ? {
                deviceId: { exact: deviceId },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              }
            : {
                facingMode: { ideal: "environment" },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setLive(true);
        const openedId = stream.getVideoTracks()[0]?.getSettings().deviceId;
        await refreshCameras();
        if (openedId) {
          setSelectedId(openedId);
        }
      } catch (error) {
        const message =
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Camera permission was refused. Allow the camera, or upload a photo of the piece."
            : "The camera could not start. Pick another device or upload a photo.";
        setCameraError(message);
      } finally {
        setStarting(false);
      }
    },
    [refreshCameras, stopCamera],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void startCamera();
    }, 0);
    const media = navigator.mediaDevices;
    const onChange = () => {
      void refreshCameras();
    };
    media?.addEventListener("devicechange", onChange);
    return () => {
      window.clearTimeout(timer);
      media?.removeEventListener("devicechange", onChange);
      stopCamera();
    };
  }, [refreshCameras, startCamera, stopCamera]);

  useEffect(() => {
    if (!selectedId || !live) return;
    const currentTrack = streamRef.current?.getVideoTracks()[0];
    const currentId = currentTrack?.getSettings().deviceId;
    if (currentId && currentId !== selectedId) {
      void startCamera(selectedId);
    }
  }, [live, selectedId, startCamera]);

  const drawLoupe = useCallback((clientX: number, clientY: number) => {
    const stage = stageRef.current;
    const video = videoRef.current;
    const canvas = loupeRef.current;
    if (!stage || !video || !canvas || !video.videoWidth) return;

    const stageRect = stage.getBoundingClientRect();
    const videoRect = video.getBoundingClientRect();
    setLoupe({ x: clientX - stageRect.left, y: clientY - stageRect.top });

    const context = canvas.getContext("2d");
    if (!context) return;

    const mapped = mapCoverPoint(
      clientX,
      clientY,
      videoRect,
      video.videoWidth,
      video.videoHeight,
    );
    const sourceSize = 90;
    const sx = mapped.sourceX - sourceSize / 2;
    const sy = mapped.sourceY - sourceSize / 2;

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.beginPath();
    context.arc(canvas.width / 2, canvas.height / 2, canvas.width / 2 - 4, 0, Math.PI * 2);
    context.clip();
    context.drawImage(video, sx, sy, sourceSize, sourceSize, 0, 0, canvas.width, canvas.height);
    context.restore();
  }, []);

  const handleCapture = () => {
    if (!videoRef.current || disabled || !live) return;
    try {
      onCapture(grabVideoFrame(videoRef.current));
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "Could not grab a frame.");
    }
  };

  return (
    <section className="camera-stage" aria-labelledby="camera-heading">
      <div className="stage-head">
        <h2 id="camera-heading">Loupe</h2>
        <p>Seat the item. Drag the loupe across a label or marking before you punch a frame.</p>
      </div>

      <div
        ref={stageRef}
        className={`viewfinder ${live ? "is-live" : ""}`}
        onPointerMove={(event) => drawLoupe(event.clientX, event.clientY)}
        onPointerLeave={() => setLoupe(null)}
        onPointerDown={(event) => drawLoupe(event.clientX, event.clientY)}
      >
        <video ref={videoRef} className="viewfinder-video" playsInline muted autoPlay />
        {!live && (
          <div className="viewfinder-empty">
            <p>{starting ? "Opening the camera…" : cameraError || "Camera is idle."}</p>
            <button
              type="button"
              className="btn btn-copper"
              onClick={() => void startCamera(selectedId || undefined)}
              disabled={starting}
            >
              {starting ? "Opening…" : "Open camera"}
            </button>
          </div>
        )}
        <canvas
          ref={loupeRef}
          className="loupe"
          width={168}
          height={168}
          style={
            loupe
              ? { transform: `translate(${loupe.x - 84}px, ${loupe.y - 84}px)`, opacity: 1 }
              : { opacity: 0 }
          }
          aria-hidden="true"
        />
        <div className="reticle" aria-hidden="true" />
      </div>

      <div className="camera-controls">
        <label className="device-picker">
          <span>Camera</span>
          <select
            value={selectedId}
            onChange={(event) => {
              const next = event.target.value;
              setSelectedId(next);
              void startCamera(next);
            }}
            disabled={cameras.length === 0 || starting}
          >
            {cameras.length === 0 ? (
              <option value="">No camera listed yet</option>
            ) : (
              cameras.map((camera) => (
                <option key={camera.deviceId} value={camera.deviceId}>
                  {camera.label}
                </option>
              ))
            )}
          </select>
        </label>

        <button
          type="button"
          className="btn btn-capture"
          onClick={handleCapture}
          disabled={!live || disabled}
        >
          Punch frame
        </button>
      </div>
    </section>
  );
}
