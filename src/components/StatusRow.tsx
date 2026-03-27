interface StatusRowProps {
  items: string[]
}

function StatusRow({ items }: StatusRowProps) {
  return (
    <div className="statusRow">
      {items.map((item) => (
        <span key={item} className={item.startsWith('Clone effect') ? 'count' : 'count'}>
          {item}
        </span>
      ))}
    </div>
  )
}

export default StatusRow
