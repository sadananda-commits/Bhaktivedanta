
export default function OnlineQuizScreen({ quizCodeInput, setQuizCodeInput, router }) {
  return (
    <div className="card" style={{ maxWidth: 420, margin: '40px auto', textAlign: 'center' }}>
                <h2><i className="fa-solid fa-gamepad" /> Join an Online Quiz</h2>
                <p style={{ color: 'var(--muted)' }}>Enter the quiz code your teacher shared.</p>
                <input
                  value={quizCodeInput}
                  onChange={e => setQuizCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. MATH7A"
                  style={{ width: '100%', padding: 12, borderRadius: 10, textAlign: 'center',
                           fontSize: 20, letterSpacing: 2, marginBottom: 16 }}
                  maxLength={12}
                />
                <button
                  className="btn-t"
                  disabled={!quizCodeInput.trim()}
                  onClick={() => router.push(`/quiz/${quizCodeInput.trim()}`)}
                >
                  Join Quiz
                </button>
              </div>
  );
}
