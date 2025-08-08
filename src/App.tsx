import { useState, useEffect } from 'react';
import './App.css';

// Data structures
interface WindowData {
  id: string;
  color: string;
  isSnapped: boolean;
  position?: { x: number; y: number };
  size?: { width: number; height: number };
}

interface LeafNode {
  type: 'leaf';
  windowId: string | null;
}

interface SplitNode {
  type: 'split';
  direction: 'horizontal' | 'vertical';
  children: GridNode[];
}

type GridNode = LeafNode | SplitNode;

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Helper functions
const generateUniqueId = () => `win-${Date.now()}-${Math.random()}`;
const getRandomColor = () => `#${Math.floor(Math.random() * 16777215).toString(16)}`;

const getLeafPathAtPoint = (
  grid: GridNode,
  point: { x: number; y: number },
  bounds: Bounds = { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight },
  path: number[] = []
): number[] => {
  if (grid.type === 'leaf') return path;
  const [child1, child2] = grid.children;
  let child1Bounds: Bounds, child2Bounds: Bounds;
  if (grid.direction === 'vertical') {
    const halfWidth = bounds.width / 2;
    child1Bounds = { x: bounds.x, y: bounds.y, width: halfWidth, height: bounds.height };
    child2Bounds = { x: bounds.x + halfWidth, y: bounds.y, width: halfWidth, height: bounds.height };
    return point.x < bounds.x + halfWidth
      ? getLeafPathAtPoint(child1, point, child1Bounds, [...path, 0])
      : getLeafPathAtPoint(child2, point, child2Bounds, [...path, 1]);
  } else {
    const halfHeight = bounds.height / 2;
    child1Bounds = { x: bounds.x, y: bounds.y, width: bounds.width, height: halfHeight };
    child2Bounds = { x: bounds.x, y: bounds.y + halfHeight, width: bounds.width, height: halfHeight };
    return point.y < bounds.y + halfHeight
      ? getLeafPathAtPoint(child1, point, child1Bounds, [...path, 0])
      : getLeafPathAtPoint(child2, point, child2Bounds, [...path, 1]);
  }
};

const getNodeAtPath = (grid: GridNode, path: number[]): GridNode => {
  let node = grid;
  for (const index of path) {
    if (node.type === 'split') {
      node = node.children[index];
    } else {
      return node;
    }
  }
  return node;
};

const setNodeInGrid = (grid: GridNode, path: number[], newNode: GridNode): GridNode => {
  if (path.length === 0) return newNode;
  const newGrid = { ...grid } as SplitNode;
  let current = newGrid;
  for (let i = 0; i < path.length - 1; i++) {
    current.children[path[i]] = { ...current.children[path[i]] };
    current = current.children[path[i]] as SplitNode;
  }
  current.children[path[path.length - 1]] = newNode;
  return newGrid;
};

const cleanUpGrid = (grid: GridNode): GridNode => {
  if (grid.type === 'leaf') return grid;
  const cleanedChildren = grid.children.map(cleanUpGrid);
  if (grid.type === 'split') {
    const [child1, child2] = cleanedChildren;
    if (child1.type === 'leaf' && child1.windowId === null) return child2;
    if (child2.type === 'leaf' && child2.windowId === null) return child1;
    return { ...grid, children: [child1, child2] };
  }
  return grid;
};

const getLeafBounds = (
  grid: GridNode,
  path: number[],
  bounds: Bounds = { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }
): Bounds => {
  if (path.length === 0) return bounds;
  const [index, ...restPath] = path;
  const node = (grid as SplitNode).children[index];
  let newBounds: Bounds;
  if ((grid as SplitNode).direction === 'vertical') {
    const halfWidth = bounds.width / 2;
    newBounds = index === 0
      ? { x: bounds.x, y: bounds.y, width: halfWidth, height: bounds.height }
      : { x: bounds.x + halfWidth, y: bounds.y, width: halfWidth, height: bounds.height };
  } else {
    const halfHeight = bounds.height / 2;
    newBounds = index === 0
      ? { x: bounds.x, y: bounds.y, width: bounds.width, height: halfHeight }
      : { x: bounds.x, y: bounds.y + halfHeight, width: bounds.width, height: halfHeight };
  }
  return getLeafBounds(node, restPath, newBounds);
};

const findLeafNodePath = (grid: GridNode, windowId: string, path: number[] = []): number[] | null => {
  if (grid.type === 'leaf') {
    if (grid.windowId === windowId) return path;
    return null;
  }
  const leftPath = findLeafNodePath(grid.children[0], windowId, [...path, 0]);
  if (leftPath) return leftPath;
  return findLeafNodePath(grid.children[1], windowId, [...path, 1]);
};

// Window Component
interface WindowProps {
  window: WindowData;
  bounds?: Bounds;
  isSnapped: boolean;
  onStartDragSnapped?: (windowId: string) => void;
  onDragFloating?: (windowId: string, position: { x: number; y: number }) => void;
  onEndDragFloating?: (windowId: string) => void;
  onClose: (windowId: string) => void;
}

const WindowComponent: React.FC<WindowProps> = ({
  window,
  bounds,
  isSnapped,
  onStartDragSnapped,
  onDragFloating,
  onEndDragFloating,
  onClose,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [showIndicator, setShowIndicator] = useState<'left' | 'right' | 'top' | 'bottom' | null>(null);

  const style: React.CSSProperties = isSnapped && bounds
    ? {
        position: 'absolute',
        left: bounds.x,
        top: bounds.y,
        width: bounds.width,
        height: bounds.height,
        backgroundColor: window.color,
      }
    : {
        position: 'absolute',
        left: window.position!.x,
        top: window.position!.y,
        width: window.size!.width,
        height: window.size!.height,
        backgroundColor: window.color,
      };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isSnapped && onStartDragSnapped) {
      onStartDragSnapped(window.id);
    } else {
      setIsDragging(true);
      const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
      setDragOffset({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging && !isSnapped && onDragFloating) {
        const newX = e.clientX - dragOffset.x;
        const newY = e.clientY - dragOffset.y;
        onDragFloating(window.id, { x: newX, y: newY });
        const screenWidth = window.innerWidth;
        const screenHeight = window.innerHeight;
        if (newX < 30) setShowIndicator('left');
        else if (newX > screenWidth - 30) setShowIndicator('right');
        else if (newY < 30) setShowIndicator('top');
        else if (newY > screenHeight - 30) setShowIndicator('bottom');
        else setShowIndicator(null);
      }
    };

    const handleMouseUp = () => {
      if (isDragging && !isSnapped && onEndDragFloating) {
        setIsDragging(false);
        setShowIndicator(null);
        onEndDragFloating(window.id);
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragOffset, isSnapped, window.id, onDragFloating, onEndDragFloating]);

  return (
    <div style={style} className="border border-gray-300">
      {showIndicator && (
        <div
          className="absolute bg-blue-200 opacity-50"
          style={{
            left: showIndicator === 'left' ? 0 : showIndicator === 'right' ? window.innerWidth - 50 : style.left,
            top: showIndicator === 'top' ? 0 : showIndicator === 'bottom' ? window.innerHeight - 50 : style.top,
            width: showIndicator === 'left' || showIndicator === 'right' ? 50 : style.width,
            height: showIndicator === 'top' || showIndicator === 'bottom' ? 50 : style.height,
          }}
        />
      )}
      <div
        className="h-8 bg-gray-200 flex justify-end items-center cursor-move"
        onMouseDown={handleMouseDown}
      >
        <button
          className="p-1 text-red-500 hover:text-red-700"
          onClick={() => onClose(window.id)}
        >
          X
        </button>
      </div>
      <div className="p-2">Window {window.id}</div>
    </div>
  );
};

// Grid Node Component
interface GridNodeProps {
  grid: GridNode;
  bounds: Bounds;
  windows: WindowData[];
  onStartDragSnapped: (windowId: string) => void;
  onClose: (windowId: string) => void;
}

const GridNodeComponent: React.FC<GridNodeProps> = ({ grid, bounds, windows, onStartDragSnapped, onClose }) => {
  if (grid.type === 'leaf') {
    const window = windows.find(w => w.id === grid.windowId);
    if (window) {
      return (
        <WindowComponent
          window={window}
          bounds={bounds}
          isSnapped={true}
          onStartDragSnapped={onStartDragSnapped}
          onClose={onClose}
        />
      );
    }
    return null;
  } else {
    const [child1, child2] = grid.children;
    let child1Bounds: Bounds, child2Bounds: Bounds;
    if (grid.direction === 'vertical') {
      const halfWidth = bounds.width / 2;
      child1Bounds = { x: bounds.x, y: bounds.y, width: halfWidth, height: bounds.height };
      child2Bounds = { x: bounds.x + halfWidth, y: bounds.y, width: halfWidth, height: bounds.height };
    } else {
      const halfHeight = bounds.height / 2;
      child1Bounds = { x: bounds.x, y: bounds.y, width: bounds.width, height: halfHeight };
      child2Bounds = { x: bounds.x, y: bounds.y + halfHeight, width: bounds.width, height: halfHeight };
    }
    return (
      <>
        <GridNodeComponent
          grid={child1}
          bounds={child1Bounds}
          windows={windows}
          onStartDragSnapped={onStartDragSnapped}
          onClose={onClose}
        />
        <GridNodeComponent
          grid={child2}
          bounds={child2Bounds}
          windows={windows}
          onStartDragSnapped={onStartDragSnapped}
          onClose={onClose}
        />
      </>
    );
  }
};

// App Component
const App: React.FC = () => {
  const [windows, setWindows] = useState<WindowData[]>([]);
  const [grid, setGrid] = useState<GridNode>({ type: 'leaf', windowId: null });

  const createWindow = () => {
    const id = generateUniqueId();
    const color = getRandomColor();
    const position = {
      x: Math.random() * (window.innerWidth - 200),
      y: Math.random() * (window.innerHeight - 200),
    };
    const size = { width: 200, height: 200 };
    setWindows(prev => [...prev, { id, color, isSnapped: false, position, size }]);
  };

  const onStartDragSnapped = (windowId: string) => {
    const window = windows.find(w => w.id === windowId);
    if (!window || !window.isSnapped) return;
    const nodePath = findLeafNodePath(grid, windowId);
    if (!nodePath) return;
    const bounds = getLeafBounds(grid, nodePath);
    const newGrid = setNodeInGrid(grid, nodePath, { type: 'leaf', windowId: null });
    setGrid(cleanUpGrid(newGrid));
    setWindows(prev =>
      prev.map(w =>
        w.id === windowId
          ? { ...w, isSnapped: false, position: { x: bounds.x, y: bounds.y }, size: { width: bounds.width, height: bounds.height } }
          : w
      )
    );
  };

  const onDragFloating = (windowId: string, newPosition: { x: number; y: number }) => {
    setWindows(prev =>
      prev.map(w =>
        w.id === windowId && !w.isSnapped ? { ...w, position: newPosition } : w
      )
    );
  };

  const onEndDragFloating = (windowId: string) => {
    const window = windows.find(w => w.id === windowId);
    if (!window || window.isSnapped) return;
    const { x, y } = window.position!;
    const screenWidth = window.innerWidth;
    const screenHeight = window.innerHeight;
    let edge: 'left' | 'right' | 'top' | 'bottom' | null = null;
    if (x < 30) edge = 'left';
    else if (x > screenWidth - 30) edge = 'right';
    else if (y < 30) edge = 'top';
    else if (y > screenHeight - 30) edge = 'bottom';
    if (edge) {
      let point: { x: number; y: number };
      if (edge === 'left') point = { x: 0, y };
      else if (edge === 'right') point = { x: screenWidth - 1, y };
      else if (edge === 'top') point = { x, y: 0 };
      else point = { x, y: screenHeight - 1 };
      const leafPath = getLeafPathAtPoint(grid, point);
      if (leafPath) {
        const leaf = getNodeAtPath(grid, leafPath);
        if (leaf.type === 'leaf') {
          const bounds = getLeafBounds(grid, leafPath);
          const isLongerAxisVertical = bounds.height > bounds.width;
          if (leaf.windowId === null) {
            const newGrid = setNodeInGrid(grid, leafPath, { type: 'leaf', windowId });
            setGrid(newGrid);
            setWindows(prev => prev.map(w => (w.id === windowId ? { ...w, isSnapped: true } : w)));
          } else {
            const direction = isLongerAxisVertical ? 'horizontal' : 'vertical';
            let newSplit: SplitNode;
            if (edge === 'left' || edge === 'top') {
              newSplit = {
                type: 'split',
                direction,
                children: [{ type: 'leaf', windowId }, { type: 'leaf', windowId: leaf.windowId }],
              };
            } else {
              newSplit = {
                type: 'split',
                direction,
                children: [{ type: 'leaf', windowId: leaf.windowId }, { type: 'leaf', windowId }],
              };
            }
            const newGrid = setNodeInGrid(grid, leafPath, newSplit);
            setGrid(newGrid);
            setWindows(prev => prev.map(w => (w.id === windowId ? { ...w, isSnapped: true } : w)));
          }
        }
      }
    }
  };

  const onClose = (windowId: string) => {
    const window = windows.find(w => w.id === windowId);
    if (!window) return;
    if (window.isSnapped) {
      const nodePath = findLeafNodePath(grid, windowId);
      if (nodePath) {
        const newGrid = setNodeInGrid(grid, nodePath, { type: 'leaf', windowId: null });
        setGrid(cleanUpGrid(newGrid));
      }
    }
    setWindows(prev => prev.filter(w => w.id !== windowId));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden">
      <GridNodeComponent
        grid={grid}
        bounds={{ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }}
        windows={windows}
        onStartDragSnapped={onStartDragSnapped}
        onClose={onClose}
      />
      {windows
        .filter(w => !w.isSnapped)
        .map(w => (
          <WindowComponent
            key={w.id}
            window={w}
            isSnapped={false}
            onDragFloating={onDragFloating}
            onEndDragFloating={onEndDragFloating}
            onClose={onClose}
          />
        ))}
      <button
        className="fixed bottom-4 right-4 bg-blue-500 text-white p-2 rounded"
        onClick={createWindow}
      >
        +
      </button>
    </div>
  );
};

export default App;