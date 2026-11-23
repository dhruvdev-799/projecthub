// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

// jsdom does not implement ResizeObserver (used by Mantine popovers/menus).
// A plain class is used because CRA's Jest config resets jest.fn() mocks.
/* eslint-disable class-methods-use-this */
class ResizeObserverStub {
  observe() {}

  unobserve() {}

  disconnect() {}
}
/* eslint-enable class-methods-use-this */
if (!('ResizeObserver' in window)) {
  Object.assign(window, { ResizeObserver: ResizeObserverStub });
}
