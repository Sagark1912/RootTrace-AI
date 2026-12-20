"""Small browser Isolation Forest for the auxiliary anomaly display.

Same reference cohort and sign convention as the sklearn dashboard. The random
splits differ. This signal is independent of disposition and attribution.
"""
import math
import random


def decision_scores(train, observations):
    rng = random.Random(12)
    limit = math.ceil(math.log2(len(train)))

    def correction(n):
        if n < 3:
            return n - 1
        return 2 * (math.log(n - 1) + 0.5772156649015329 - (n - 1) / n)

    def grow(rows, depth):
        if depth < limit and len(rows) > 1:
            features = list(range(len(rows[0])))
            rng.shuffle(features)
            for j in features:
                values = [row[j] for row in rows]
                low, high = min(values), max(values)
                if high > low:
                    cut = min(rng.uniform(low, high), math.nextafter(high, low))
                    left = grow([r for r in rows if r[j] <= cut], depth + 1)
                    right = grow([r for r in rows if r[j] > cut], depth + 1)
                    return j, cut, left, right
        return depth + correction(len(rows))

    def length(tree, row):
        while isinstance(tree, tuple):
            j, cut, left, right = tree
            tree = left if row[j] <= cut else right
        return tree

    forest = [grow(train, 0) for _ in range(48)]
    scale = len(forest) * correction(len(train))
    return [round(0.5 - 2 ** (-sum(length(t, row) for t in forest) / scale), 4)
            for row in observations]
