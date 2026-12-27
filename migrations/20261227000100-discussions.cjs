/**
 * Replies and reactions move out of the post they are under, into collections
 * of their own, and the post keeps only how many there are. All of it happens
 * inside the database, so its size does not matter much.
 *
 * `down` puts them back where the previous release looks for them.
 */
const KINDS = ['useful', 'agree', 'funny', 'seen_it'];
const has = async (db, name) => (await db.listCollections({ name }).toArray()).length > 0;

module.exports = {
  async up(db) {
    if (!(await has(db, 'posts'))) return;
    const posts = db.collection('posts');
    // What makes running this twice safe.
    await db.collection('postreactions').createIndex({ post: 1, user: 1, kind: 1 }, { unique: true });
    await posts.aggregate([
      { $match: { 'comments.0': { $exists: true } } },
      { $unwind: '$comments' },
      {
        $replaceWith: {
          $mergeObjects: [
            { markedUseful: false, createdAt: '$createdAt' }, '$comments',
            { post: '$_id', campus: '$campus', everyone: { $eq: ['$audience', 'everyone'] } },
          ],
        },
      },
      { $merge: { into: 'postreplies', on: '_id', whenMatched: 'keepExisting' } },
    ]).toArray();
    await posts.aggregate([
      { $match: { reactions: { $type: 'object' } } },
      { $project: { given: { $objectToArray: '$reactions' } } },
      { $unwind: '$given' }, { $unwind: '$given.v' }, { $match: { 'given.k': { $in: KINDS } } },
      { $project: { _id: 0, post: '$_id', user: '$given.v', kind: '$given.k' } },
      { $group: { _id: { post: '$post', user: '$user', kind: '$kind' } } },
      { $replaceWith: '$_id' },
      { $merge: { into: 'postreactions', on: ['post', 'user', 'kind'], whenMatched: 'keepExisting' } },
    ], { allowDiskUse: true }).toArray();
    const count = (kind) => ({ $size: { $ifNull: [`$reactions.${kind}`, []] } });
    const standing = { $filter: { input: { $ifNull: ['$comments', []] }, as: 'c', cond: { $and: [{ $not: ['$$c.hiddenAt'] }, { $not: ['$$c.heldAt'] }] } } };
    await posts.updateMany({ $or: [{ reactions: { $exists: true } }, { comments: { $exists: true } }] }, [
      { $set: { reactionCounts: Object.fromEntries(KINDS.map((kind) => [kind, count(kind)])), commentCount: { $size: standing } } },
      { $unset: ['reactions', 'comments'] },
    ]);
  },

  async down(db) {
    if (!(await has(db, 'postreplies'))) return;
    await db.collection('posts').updateMany({}, { $set: { comments: [], reactions: Object.fromEntries(KINDS.map((kind) => [kind, []])) } });
    await db.collection('postreplies').aggregate([
      { $sort: { post: 1, createdAt: 1 } },
      { $group: { _id: '$post', comments: { $push: { $unsetField: { field: 'post', input: { $unsetField: { field: 'campus', input: { $unsetField: { field: 'everyone', input: '$$ROOT' } } } } } } } } },
      { $merge: { into: 'posts', on: '_id', whenMatched: 'merge', whenNotMatched: 'discard' } },
    ], { allowDiskUse: true }).toArray();
    const only = (kind) => ({ $filter: { input: '$all', as: 'one', cond: { $eq: ['$$one.kind', kind] } } });
    const usersOf = (kind) => ({ $map: { input: only(kind), as: 'one', in: '$$one.user' } });
    await db.collection('postreactions').aggregate([
      { $group: { _id: '$post', all: { $push: { user: '$user', kind: '$kind' } } } },
      { $project: { reactions: Object.fromEntries(KINDS.map((kind) => [kind, usersOf(kind)])) } },
      { $merge: { into: 'posts', on: '_id', whenMatched: 'merge', whenNotMatched: 'discard' } },
    ], { allowDiskUse: true }).toArray();
    await db.collection('posts').updateMany({}, { $unset: { reactionCounts: '' } });
    await db.collection('postreplies').drop();
    await db.collection('postreactions').drop();
  },
};
