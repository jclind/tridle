import { useState, useEffect, useRef } from 'react'
import TridleRow from '../TridleRow/TridleRow'
import KeyBoard from './KeyBoard/KeyBoard'
import EndGameModal from '../EndGameModal/EndGameModal'
import { setLocalStorage, setUserGameStats } from '../../util/setLocalStorage'
import { logGameEvent } from '../../client/analytics'

import './Tridle.scss'
import { threeLetterWords } from '../../assets/data/threeLetterWords'
import { useTridleNumber, answerFor } from '../../util/useDailyAnswer'

const NUM_GUESSES = 8
const LTRS_IN_WORD = 3

// The answer alone can't say which day a saved game is from: 52 answers come up
// more than once, and YET comes up twice in three days. Games saved before the
// number was stored have only the answer to go by.
const isSameGame = (savedGame, answer, tridleNumber) =>
  savedGame.solution === answer &&
  (savedGame.tridleNumber === undefined ||
    savedGame.tridleNumber === tridleNumber)

// A save that can't be read counts as no save, or the whole page stays blank.
const readSavedGame = () => {
  try {
    return JSON.parse(localStorage.getItem('current-game'))
  } catch {
    return null
  }
}

const Tridle = () => {
  // Get daily answer
  const tridleNumber = useTridleNumber()
  const answer = answerFor(tridleNumber)

  let localCurrGameData = readSavedGame()

  const [gameStatus, setGameStatus] = useState(() => {
    if (localCurrGameData && localCurrGameData.gameStatus)
      return localCurrGameData.gameStatus
    return 'IN_PROGRESS'
  })

  const [gameOverModal, setGameOverModal] = useState(false)

  const [selectedRow, setSelectedRow] = useState(() => {
    if (localCurrGameData && localCurrGameData.selectedRow)
      return localCurrGameData.selectedRow
    return 0
  })
  const [pastWords, setPastWords] = useState(() => {
    if (localCurrGameData && localCurrGameData.pastWords)
      return localCurrGameData.pastWords
    return []
  })
  const [currWord, setCurrWord] = useState([])
  const [currWordValid, setCurrWordValid] = useState(true)

  useEffect(() => {
    // if (localCurrGameData.gameStatus) {
    //   setUserGameStats('WON', selectedRow + 1)
    // }
  }, [gameStatus])

  const showGame = (gameStatus, selectedRow, pastWords) => {
    setGameStatus(gameStatus)
    setGameOverModal(false)
    setSelectedRow(selectedRow)
    setPastWords(pastWords)
    setCurrWord([])
  }

  // The day the game on the board belongs to
  const boardDay = useRef(tridleNumber)

  // Set localStorage if pastWords or the day changes
  useEffect(() => {
    const isNewDay = boardDay.current !== tridleNumber
    boardDay.current = tridleNumber
    if (
      localCurrGameData
        ? !isSameGame(localCurrGameData, answer, tridleNumber)
        : isNewDay
    ) {
      setLocalStorage('IN_PROGRESS', 0, [], answer, tridleNumber)
      showGame('IN_PROGRESS', 0, [])
    } else if (isNewDay) {
      // Another tab already started today's game. The board here still holds
      // yesterday's, so saving it would overwrite today's.
      const { gameStatus, selectedRow, pastWords } = localCurrGameData
      showGame(gameStatus, selectedRow, pastWords)
    } else {
      setLocalStorage(gameStatus, selectedRow, pastWords, answer, tridleNumber)
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastWords, tridleNumber])

  // Follow the game when another tab plays it. A tab left on an older board let
  // the player finish the same puzzle again, and the stats counted it twice.
  useEffect(() => {
    const followOtherTab = e => {
      const savedGame = readSavedGame()
      if (
        e.key === 'current-game' &&
        savedGame &&
        isSameGame(savedGame, answer, tridleNumber)
      ) {
        showGame(savedGame.gameStatus, savedGame.selectedRow, savedGame.pastWords)
      }
    }
    window.addEventListener('storage', followOtherTab)
    return () => window.removeEventListener('storage', followOtherTab)
  }, [answer, tridleNumber])

  const addLetterToCurrWord = key => {
    // Don't allow input after game has finished
    if (
      currWord.length >= LTRS_IN_WORD ||
      gameStatus === 'WON' ||
      gameStatus === 'LOST'
    ) {
      return
    }
    // Add typed key to currWord array
    return setCurrWord(oldArray => [...oldArray, key.toUpperCase()])
  }
  const deleteLetter = () => {
    const newArr = currWord.slice(0, currWord.length - 1)
    setCurrWord([...newArr])
  }

  const enterWord = (wordArr, selectedRow) => {
    const letters = []
    wordArr.forEach((ltr, idx) => {
      // if the current word letter matches the equal indexed letter in answer, the letter is correct
      if (answer.split('')[idx] === wordArr[idx]) {
        letters.push({ letter: ltr, position: 'eq' })
      } else if (answer.includes(ltr)) {
        let modWord = answer
        let splitCurrWord = currWord.join('').slice(0, idx) // get array of characters up to the current idx in forEach

        const numCurrLtrInAnswer = modWord.split(ltr).length - 1 // gets number of times the current letter is in the answer
        const numCurrLtrInCurrWord = splitCurrWord.split(ltr).length - 1 // gets number of times the current letter is in the current word

        let numCorrect = 0 // Holds amount of times the current letter is correctly placed the answer word
        wordArr.forEach((currLtr, i) => {
          // If the current letter matches the letter in the same index in answer, increment numCorrect
          if (answer.split('')[i] === wordArr[i] && wordArr[i] === ltr) {
            numCorrect++
          }
        })

        // If the number of times the current letter is in the answer is greater than both the number of times the letter is correct in the current word,
        // and the number of time the current letter is in the current word, the current letter is marked as 'in' the answer
        // Simply, we are making sure the character isn't marked as 'in' the word too many times
        if (
          numCurrLtrInAnswer > numCurrLtrInCurrWord &&
          numCurrLtrInAnswer > numCorrect
        ) {
          letters.push({ letter: ltr, position: 'in' })
        } else {
          letters.push({ letter: ltr, position: 'nin' })
        }
      } else {
        letters.push({ letter: ltr, position: 'nin' })
      }
    })

    // Check if word is correct
    const allLettersCorrect =
      letters.filter(ltr => ltr.position !== 'eq').length === 0
    if (allLettersCorrect) {
      setGameStatus('WON')
      setUserGameStats('WON', selectedRow)
      logGameEvent('WON', selectedRow)
    } else if (selectedRow >= NUM_GUESSES) {
      setGameStatus('LOST')
      setUserGameStats('LOST')
      logGameEvent('LOST', selectedRow)
    }

    return letters
  }
  const submitWord = () => {
    const currSelectedRow = selectedRow + 1
    const currWordLength = currWord.length

    // If the current word doesn't have the correct amount of characters, return
    if (currWordLength !== LTRS_IN_WORD) {
      return
    }
    // Check the word here rather than trusting currWordValid, which an effect
    // sets after render. enterWord records wins and losses, so it only runs
    // for complete dictionary words.
    if (!threeLetterWords.includes(currWord.join('').toLowerCase())) {
      setCurrWord([])
      return
    }
    const words = enterWord(currWord, currSelectedRow)
    // Set the row first. Updates from the window keydown listener aren't
    // batched, and the effect that saves the game runs when pastWords changes.
    setSelectedRow(currSelectedRow)
    setPastWords(prevWords => [...prevWords, { word: currWordLength, words }])
    setCurrWord([])
  }

  // Chrome focuses a button on a mouse click, and Enter then clicks it again:
  // after C, A, T on the on-screen keys, Enter submitted CAT and typed a second
  // T. Clicked buttons don't take focus, so Enter only means submit.
  useEffect(() => {
    const keepFocusOffButtons = e => {
      if (e.target.closest('.modal') || !e.target.closest('button')) return
      e.preventDefault()
      document.activeElement.blur()
    }
    document.addEventListener('mousedown', keepFocusOffButtons)
    return () => document.removeEventListener('mousedown', keepFocusOffButtons)
  }, [])

  // Event Listeners
  useEffect(() => {
    // If the currWord is LTRS_IN_WORD characters long, check it's validity as a word
    if (currWord.length === LTRS_IN_WORD) {
      setCurrWordValid(
        threeLetterWords.indexOf(currWord.join('').toLowerCase()) !== -1
      )
    } else {
      setCurrWordValid(true)
    }
    // Call functions based on keyboard event listeners
    const keyEvents = e => {
      // Keys pressed while a dialog is open are for the dialog
      if (document.body.classList.contains('ReactModal__Body--open')) return
      if (gameStatus === 'IN_PROGRESS') {
        // Enter belongs to the button the player tabbed to, if there is one
        if (e.key === 'Enter' && e.target.closest?.('button, a')) return
        // If a letter is typed, add that letter to the current word as long as the current word isn't max length
        if (
          e.key.length === 1 &&
          e.key.match(/^[a-zA-Z]*$/) &&
          !e.altKey &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          // A closed dialog hands focus back to the button that opened it
          document.activeElement.blur()
          if (currWord.length >= LTRS_IN_WORD) {
            return
          }
          addLetterToCurrWord(e.key)
        }
        if (e.key === 'Backspace') {
          deleteLetter()
        }
        if (e.key === 'Enter') {
          submitWord()
        }
      }
    }

    window.addEventListener('keydown', keyEvents)

    return () => window.removeEventListener('keydown', keyEvents)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currWord, currWordValid])

  return (
    <main className='tridle-container'>
      <EndGameModal
        gameOverModal={gameOverModal}
        setGameOverModal={setGameOverModal}
        gameStatus={gameStatus}
        selectedRow={selectedRow}
        answer={answer}
        tridleNumber={tridleNumber}
        pastWords={pastWords}
      />
      <div className='puzzle-container'>
        <div className='tridle'>
          <Rows
            selectedRow={selectedRow}
            currWord={currWord}
            pastWords={pastWords}
            currWordValid={currWordValid}
          />
        </div>
      </div>
      <KeyBoard
        pastWords={pastWords}
        addLetter={addLetterToCurrWord}
        deleteLetter={deleteLetter}
        submitWord={submitWord}
      />
    </main>
  )
}

const Rows = ({ selectedRow, currWord, pastWords, currWordValid }) => {
  const rows = []
  for (let i = 0; i < NUM_GUESSES; i++) {
    rows.push(
      <TridleRow
        key={i}
        isSelected={selectedRow === i}
        currWord={currWord}
        pastWord={pastWords[i]}
        currWordValid={currWordValid}
        LTRS_IN_WORD={LTRS_IN_WORD}
      />
    )
  }
  return rows
}

export default Tridle
