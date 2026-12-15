let supportsDisplayTransitionCache: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransitionCache !== undefined) {
    return supportsDisplayTransitionCache;
  }
  if (
    typeof window === "undefined" ||
    !window.CSS?.supports?.("transition-behavior", "allow-discrete") ||
    !document.body
  ) {
    return false;
  }

  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransitionCache = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransitionCache;
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.CSS?.supports?.("overlay", "auto")) &&
    canTransitionDisplay()
  );
}

/**
 * Animates a native top-layer <dialog> closed across Chromium, Firefox, and Safari,
 * waiting for CSS exit transitions when top-layer discrete `display` transition is unsupported.
 */
export async function closeAnimatedDialog(
  dialog: HTMLDialogElement,
  onAfterClose: () => void,
): Promise<void> {
  if (!dialog.open) {
    onAfterClose();
    return;
  }

  if (!supportsTopLayerExit()) {
    if (dialog.hasAttribute("data-closing")) {
      return;
    }
    dialog.setAttribute("data-closing", "");
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((animation) => animation.finished)),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
    }
    dialog.removeAttribute("data-closing");
  }

  if (dialog.open) {
    dialog.close();
  }
  onAfterClose();
}
