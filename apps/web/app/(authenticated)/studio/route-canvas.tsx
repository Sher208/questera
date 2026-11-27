import { nextChallengeId, type Challenge } from '@questera/contracts';
import { Background, Controls, MarkerType, Position, ReactFlow, type Edge, type Node } from '@xyflow/react';
import { useMemo } from 'react';

export function RouteCanvas({ challenges }: { challenges: Challenge[] }) {
  const { nodes, edges } = useMemo(() => layout(challenges), [challenges]);

  return (
    <section className="grid gap-2" aria-labelledby="route-map-heading">
      <div>
        <h3 id="route-map-heading" className="font-semibold">Route map</h3>
        <p className="text-sm text-muted">Select a challenge to edit its details and connections.</p>
      </div>
      <div className="studio-route-canvas">
        <ReactFlow nodes={nodes} edges={edges} fitView minZoom={0.1} maxZoom={1.5} forceColorMode="light"
          nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} edgesFocusable={false}
          elementsSelectable={false} panOnScroll={false} zoomOnScroll={false}>
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </section>
  );
}

function layout(challenges: Challenge[]) {
  const indexes = new Map(challenges.map(({ id }, index) => [id, index]));
  const depths = new Map<string, number>();
  const rows = new Map<number, Node[]>();
  const edges: Edge[] = [];

  challenges.forEach((challenge, index) => {
    const depth = depths.get(challenge.id) ?? 0;
    const row = rows.get(depth) ?? [];
    const title = challenge.title || 'Untitled challenge';
    row.push({
      id: challenge.id,
      position: { x: row.length * 250, y: depth * 114 },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      className: 'studio-route-node',
      data: { label: (
        <button type="button" className="nodrag nopan pointer-events-auto block w-full cursor-pointer truncate px-2 py-2" title={title}
          onClick={() => document.getElementById(`challenge-${challenge.id}`)?.focus()}>
          {index + 1}. {title}
        </button>
      ) },
    });
    rows.set(depth, row);

    const outcomes = challenge.type === 'ROUTE_CHOICE'
      ? (challenge.routes ?? []).map(({ label, nextChallengeId }, choice) => ({ label: label.trim() || `Route ${choice + 1}`, nextChallengeId }))
      : [{ label: undefined, nextChallengeId: nextChallengeId(challenges, challenge) }];
    outcomes.forEach(({ label, nextChallengeId: target }, choice) => {
      if (!target || (indexes.get(target) ?? -1) <= index) return;
      depths.set(target, Math.max(depths.get(target) ?? 0, depth + 1));
      edges.push({ id: `${challenge.id}/${choice}`, source: challenge.id, target, type: 'smoothstep',
        label: label && label.length > 30 ? `${label.slice(0, 29)}…` : label, ariaLabel: label,
        markerEnd: { type: MarkerType.ArrowClosed }, labelShowBg: true });
    });
  });

  const nodes = [...rows.values()].flatMap(row => row.map(node => ({
    ...node, position: { ...node.position, x: node.position.x - (row.length - 1) * 125 },
  })));
  return { nodes, edges };
}
