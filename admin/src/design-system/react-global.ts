// 디자인 시스템 번들(bundle.js)은 window.React 를 쓰는 고전 스크립트다. 번들보다 먼저 불려야 한다.
import * as React from 'react'

declare global {
  interface Window {
    React: typeof React
  }
}

window.React = React
