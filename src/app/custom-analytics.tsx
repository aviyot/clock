"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "va-disable";
const REQUIRED_TAPS = 5;
const MAX_TAP_INTERVAL_MS = 2000;
const CORNER_SIZE_PX = 64;
const TOAST_DURATION_MS = 3000;

function handleBeforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    if (
      typeof window !== "undefined" &&
      window.localStorage.getItem(STORAGE_KEY) === "1"
    ) {
      return null;
    }
  } catch {
    // Ignore storage errors (e.g. restricted private browsing or WebView)
  }
  return event;
}

export function useToggleAnalytics() {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const tapCountRef = useRef(0);
  const lastTapAtRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  const toggleAnalytics = useCallback(() => {
    try {
      const isDisabled = window.localStorage.getItem(STORAGE_KEY) === "1";
      if (isDisabled) {
        window.localStorage.removeItem(STORAGE_KEY);
        showToast("אנליטיקס: מופעל (אתה נספר)");
      } else {
        window.localStorage.setItem(STORAGE_KEY, "1");
        showToast("אנליטיקס: מושבת (אתה לא נספר)");
      }
    } catch {
      showToast("לא ניתן לגשת ל-localStorage");
    }
  }, [showToast]);

  const registerTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapAtRef.current <= MAX_TAP_INTERVAL_MS) {
      tapCountRef.current += 1;
    } else {
      tapCountRef.current = 1;
    }
    lastTapAtRef.current = now;

    if (tapCountRef.current >= REQUIRED_TAPS) {
      tapCountRef.current = 0;
      lastTapAtRef.current = 0;
      toggleAnalytics();
    }
  }, [toggleAnalytics]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;

      const inBottomLeftCorner =
        event.clientX <= CORNER_SIZE_PX &&
        window.innerHeight - event.clientY <= CORNER_SIZE_PX;

      if (inBottomLeftCorner) {
        registerTap();
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, {
      capture: true,
      passive: true,
    });

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, {
        capture: true,
      });
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [registerTap]);

  return { toastMessage, registerTap };
}

export function CustomAnalytics() {
  const { toastMessage } = useToggleAnalytics();

  return (
    <>
      {process.env.NODE_ENV === "production" && (
        <Analytics beforeSend={handleBeforeSend} />
      )}
      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            bottom: "20px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 2147483647,
            pointerEvents: "none",
            userSelect: "none",
            cursor: "default",
            backgroundColor: "rgba(17, 24, 39, 0.94)",
            color: "#ffffff",
            padding: "10px 18px",
            borderRadius: "9999px",
            fontSize: "14px",
            fontWeight: 500,
            lineHeight: 1.4,
            boxShadow: "0 10px 25px rgba(0, 0, 0, 0.25)",
            whiteSpace: "nowrap",
            direction: "rtl",
          }}
        >
          {toastMessage}
        </div>
      ) : null}
    </>
  );
}
