import Icon from './Icon.jsx'

/** An empty screen is an invitation to act, so it always carries one. */
export default function EmptyState({ icon = 'empty', title, text, action }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={20} /></div>
      <p className="empty-title">{title}</p>
      {text && <p className="empty-text">{text}</p>}
      {action}
    </div>
  )
}
