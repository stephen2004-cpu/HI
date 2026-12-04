import { useLayoutEffect, useRef, useState, type ReactElement } from 'react';

/** Allow a closing dialog to fade after its controls have become inert. */
export default function ModalMotion({
  children,
  backdrop = false,
  onBackdropClick,
}: {
  children: ReactElement | null;
  backdrop?: boolean;
  onBackdropClick?: () => void;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [presence, setPresence] = useState({
    current: children,
    retained: children,
    instance: 0,
  });
  if (presence.current !== children) {
    setPresence({
      current: children,
      retained: children ?? presence.retained,
      instance:
        children && !presence.current
          ? presence.instance + 1
          : presence.instance,
    });
  }
  const closing = !children && !!presence.retained;

  useLayoutEffect(() => {
    if (!closing) return;
    const container = wrapper.current!;
    const active = document.activeElement;
    if (active === document.body || container.contains(active)) {
      opener.current?.focus({ preventScroll: true });
    }
    opener.current = null;
    // A visual exit no longer represents an editor in use.
    container
      .querySelectorAll('[data-workspace-editing]')
      .forEach((element) => {
        element.removeAttribute('data-workspace-editing');
      });

    const panel = container.firstElementChild;
    const transitions = (
      container.getAnimations?.({ subtree: true }) ?? []
    ).filter((animation) => {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      return target === container || target === panel;
    });
    let closed = false;
    const remove = () => {
      if (!closed) setPresence((state) => ({ ...state, retained: null }));
    };
    if (transitions.length) {
      void Promise.allSettled(
        transitions.map((animation) => animation.finished),
      ).then(remove);
    } else {
      remove();
    }
    return () => {
      closed = true;
    };
  }, [closing]);

  if (!presence.retained) return null;
  return (
    <div
      key={presence.instance}
      className={backdrop ? 'modal-motion modal-backdrop' : 'modal-motion'}
      ref={wrapper}
      inert={closing}
      onClick={onBackdropClick}
      onFocusCapture={(event) => {
        const from = event.relatedTarget;
        if (
          from instanceof HTMLElement &&
          !event.currentTarget.contains(from)
        ) {
          opener.current = from;
        }
      }}
    >
      {children ?? presence.retained}
    </div>
  );
}
