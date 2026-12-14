// Adapt to Telegram's host controls without depending on any account data.
export function connectTelegram({resize, pause, back}) {
  const app = globalThis.Telegram?.WebApp;
  if (!app?.platform || app.platform === 'unknown') return null;

  document.documentElement.classList.add('telegram-mini-app');
  const supports = version => app.isVersionAtLeast?.(version);
  if (supports('6.1')) {
    app.setHeaderColor('#151332');
    app.setBackgroundColor('#151332');
    app.BackButton.onClick(back);
  }
  app.onEvent('viewportChanged', event => {
    if (event.isStateStable) requestAnimationFrame(resize);
  });
  if (supports('8.0')) app.onEvent('deactivated', pause);
  app.expand();
  app.ready();

  let wasPlaying, wasInRun, hadBack;
  return {
    setState(mode, dialogOpen) {
      const playing = mode === 'play';
      const inRun = playing || mode === 'pause';
      const canGoBack = inRun || mode === 'over' || dialogOpen;
      if (playing !== wasPlaying && supports('7.7')) {
        if (playing) app.disableVerticalSwipes();
        else app.enableVerticalSwipes();
      }
      if (inRun !== wasInRun && supports('6.2')) {
        if (inRun) app.enableClosingConfirmation();
        else app.disableClosingConfirmation();
      }
      if (canGoBack !== hadBack && supports('6.1')) {
        if (canGoBack) app.BackButton.show();
        else app.BackButton.hide();
      }
      wasPlaying = playing;
      wasInRun = inRun;
      hadBack = canGoBack;
    },
    openLink: url => app.openLink(url),
  };
}
