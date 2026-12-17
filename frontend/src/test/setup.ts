import '@testing-library/jest-dom'

Object.defineProperty(HTMLMediaElement.prototype, 'play', {
  configurable: true,
  value: () => Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError')),
})

Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
  configurable: true,
  value: () => {},
})
