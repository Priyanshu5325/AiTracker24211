export default function Header({ llm }) {
  const on = llm?.connected;
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <header className="masthead">
      <div className="mast-bar">
        <span>{today}</span>
        <div className={`badge ${on ? 'on' : llm ? 'off' : ''}`}>
          <span>{llm ? (on ? <>AI brain: <b>{llm.label}</b>, {llm.model}</> : <>AI brain: <b>not connected</b> (basic parser)</>) : 'Connecting…'}</span>
        </div>
      </div>
      <h1>Say it. It's done.</h1>
      <p className="sub">Speak an expense or a reminder. The AI works out what you mean, saves it, and talks back.</p>
    </header>
  );
}
