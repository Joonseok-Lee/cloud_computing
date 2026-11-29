// 일기 교환 디자인 시스템 (https://claude.ai/artifact/AJHcUFLMgh4KfM1d3QBd7N) 을 그대로 쓴다.
// tokens.css · bundle.css · bundle.js · fonts/ 는 디자인 시스템에서 복사한 파일이다. 고치지 말고 디자인 시스템에서 다시 받는다.
// 순서가 중요하다: react-global 이 window.React 를 놓은 뒤 bundle.js 가 window.Ilgi 를 만든다.
import './react-global'
import './bundle.js'
import './tokens.css'
import './bundle.css'

export type * from './ilgi-types'

const Ilgi = window.Ilgi

export const {
  Avatar,
  Badge,
  Button,
  DiaryPage,
  EmptyState,
  ExchangeRow,
  Icon,
  SettingsRow,
  TextField,
} = Ilgi
