import "@testing-library/jest-dom";

// Polyfill ResizeObserver for Recharts inside jsdom
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};
