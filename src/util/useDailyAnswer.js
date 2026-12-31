import { useState, useEffect } from 'react'
import diffDays from './diffDays'
import { answers } from '../assets/data/threeLetterWords'

const startDate = new Date(
  'Wed Mar 30 2022 00:00:00 GMT-0400 (Eastern Daylight Time)'
)

// The puzzle's number is the count of days since the start date, from local
// midnight. From new Date() directly, diffDays rounds up after noon and the
// number ran one ahead of the answer.
export const getTridleNumber = () => {
  const currDate = new Date()
  currDate.setHours(0, 0, 0, 0)
  return diffDays(startDate, currDate)
}

// Returns word from answers array of words based on the puzzle number. Answer
// will be the same for everyone every day
export const answerFor = tridleNumber =>
  answers[tridleNumber % 427].toUpperCase()

export function useTridleNumber() {
  const [tridleNumber, setTridleNumber] = useState(getTridleNumber)

  useEffect(() => {
    // Update the puzzle at the start of every day. A sleeping laptop stops
    // timers but not the clock, so one long timer until midnight ran hours late
    // the next morning. This looks again at least once a minute, and as soon as
    // the player comes back to the tab.
    let timeoutId
    const checkDay = () => {
      clearTimeout(timeoutId)
      setTridleNumber(getTridleNumber)
      const nextMidnight = new Date()
      nextMidnight.setHours(24, 0, 0, 0)
      timeoutId = setTimeout(checkDay, Math.min(nextMidnight - new Date(), 60000))
    }
    checkDay()
    document.addEventListener('visibilitychange', checkDay)
    return () => {
      clearTimeout(timeoutId)
      document.removeEventListener('visibilitychange', checkDay)
    }
  }, [])

  return tridleNumber
}
