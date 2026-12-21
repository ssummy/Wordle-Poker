import type { TreeNode } from '@wordle/shared';
import { NodeView, type NodeActions } from './BranchView';

/** A root Tree of the HUD (Req 5.5, 5.8, 6.1). */
export function TreeView({ node, actions, index }: { node: TreeNode; actions: NodeActions; index: number }) {
  return <NodeView node={node} actions={actions} kind="tree" index={index} />;
}
