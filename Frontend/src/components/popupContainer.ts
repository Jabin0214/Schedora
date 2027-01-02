/**
 * Where lists, calendars and other popups are added. By default that is the page itself, so a popup opened
 * from a window moves away from its field as soon as the page behind the window scrolls. It is put back a
 * moment later, and an option that was clicked just then is not chosen. Inside the window it stays in place.
 */
export const popupContainer = (trigger?: HTMLElement): HTMLElement =>
  trigger?.closest<HTMLElement>('.ant-modal-container, .ant-drawer-body') ?? document.body;
