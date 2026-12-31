import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act } from 'react'
import { render, screen } from '@testing-library/react'
import Tridle from './Tridle'
import { answers } from '../../assets/data/threeLetterWords'
import { setUserGameStats } from '../../util/setLocalStorage'

vi.mock('../../client/analytics', () => ({ logGameEvent: vi.fn() }))
vi.mock('../../client/firebase', () => ({ app: {}, db: {}, analytics: {} }))

const HOUR = 60 * 60 * 1000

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
const readStats = () => JSON.parse(localStorage.getItem('user-game-stats'))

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

describe('an answer that comes up twice', () => {
  it('starts a fresh game when the last one played had the same answer', () => {
    // YET is the answer on day 37 and again on day 39. Skipping day 38 used
    // to bring back the finished day-37 game and lock the player out.
    expect(answers[37]).toBe(answers[39])
    goToDay(37)
    const { unmount } = render(<Tridle />)
    guess(answers[37])
    expect(screen.getByText('Puzzle Solved!')).toBeTruthy()
    unmount()

    goToDay(39)
    const next = render(<Tridle />)
    expect(screen.queryByText('Puzzle Solved!')).toBeNull()
    expect(board(next.container)).toBe('')
    guess(answers[39])
    expect(readStats().totalGames).toBe(2)
  })
})

describe('two tabs open at midnight', () => {
  it("picks up today's game from the other tab instead of yesterday's board", () => {
    goToDay(10, 23)
    const { container } = render(<Tridle />)
    guess(answers[10])
    expect(readGame().gameStatus).toBe('WON')

    // The other tab rolls over first and its player makes a guess there.
    const today = {
      gameStatus: 'IN_PROGRESS',
      selectedRow: 1,
      pastWords: [
        {
          word: 3,
          words: [...'FOX'].map(letter => ({ letter, position: 'nin' })),
        },
      ],
      solution: answers[11].toUpperCase(),
    }
    localStorage.setItem('current-game', JSON.stringify(today))
    act(() => {
      vi.advanceTimersByTime(HOUR)
    })

    expect(board(container)).toBe('FOX')
    expect(readGame()).toMatchObject(today)
    expect(screen.queryByText('Puzzle Solved!')).toBeNull()
  })
})

describe('two tabs open on the same day', () => {
  it('counts the game once when it was finished in the other tab', () => {
    goToDay(10)
    render(<Tridle />)
    const solution = answers[10].toUpperCase()

    localStorage.setItem(
      'current-game',
      JSON.stringify({
        gameStatus: 'WON',
        selectedRow: 1,
        pastWords: [
          {
            word: 3,
            words: [...solution].map(letter => ({ letter, position: 'eq' })),
          },
        ],
        solution,
        tridleNumber: 10,
      })
    )
    setUserGameStats('WON', 1)
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'current-game' }))
    })
    guess(answers[10])

    expect(readStats()).toMatchObject({ totalGames: 1, winStreak: 1 })
  })
})

describe('a saved game that is damaged or gone', () => {
  it('starts a fresh game when the save cannot be read', () => {
    goToDay(10)
    localStorage.setItem('current-game', '{bad')
    const { container } = render(<Tridle />)
    expect(board(container)).toBe('')
    expect(readGame()).toMatchObject({ gameStatus: 'IN_PROGRESS', tridleNumber: 10 })
  })

  it("does not save yesterday's win as today's when storage was cleared", () => {
    goToDay(10, 23)
    const { container } = render(<Tridle />)
    guess(answers[10])
    localStorage.clear()
    act(() => {
      vi.advanceTimersByTime(HOUR)
    })
    expect(board(container)).toBe('')
    expect(readGame()).toMatchObject({ gameStatus: 'IN_PROGRESS', tridleNumber: 11 })
  })
})
