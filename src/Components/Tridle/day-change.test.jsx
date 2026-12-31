import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act } from 'react'
import { render } from '@testing-library/react'
import Tridle from './Tridle'
import { answers } from '../../assets/data/threeLetterWords'

vi.mock('../../client/analytics', () => ({ logGameEvent: vi.fn() }))
vi.mock('../../client/firebase', () => ({ app: {}, db: {}, analytics: {} }))

// 11:00 on answer-day idx, in the suite's zone (vite.config.mjs)
const goToDay = (idx, hour = 11) =>
  vi.setSystemTime(new Date(2022, 2, 30 + idx, hour))

const guess = word =>
  [...word, 'Enter'].forEach(key =>
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    })
  )
const board = container =>
  [...container.querySelectorAll('.tridle-tile')]
    .map(tile => tile.textContent)
    .join('')
const readGame = () => JSON.parse(localStorage.getItem('current-game'))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('a tab that slept through midnight', () => {
  // A sleeping laptop stops the timer but not the clock, so the test moves
  // the date without running any timers.
  it('shows the new puzzle when the player comes back to the tab', () => {
    goToDay(10)
    const { container } = render(<Tridle />)
    guess('dog')
    expect(board(container)).toBe('DOG')

    goToDay(11)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(board(container)).toBe('')
    expect(readGame().solution).toBe(answers[11].toUpperCase())
  })

  it('shows the new puzzle within a minute if the tab was in front all along', () => {
    goToDay(10)
    const { container } = render(<Tridle />)
    guess('dog')

    goToDay(11)
    act(() => {
      vi.advanceTimersByTime(60 * 1000)
    })

    expect(board(container)).toBe('')
  })
})
