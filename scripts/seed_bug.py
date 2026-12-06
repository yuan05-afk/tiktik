#!/usr/bin/env python3
"""Write the sem-lock bug into the brake-by-wire source as ordinary code, for the agent-loop demo.

The demo normally picks its bug at run time (TIKTIK_BUG). A coding agent asked to "make the
contracts pass" should instead face a real defect in the code, with no switch and no comment
that names it. This rewrites examples/brake-by-wire/src/common.h so the shared-state lock is a
semaphore. Undo with:  git checkout -- examples/brake-by-wire/src/common.h
"""
import sys
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "examples/brake-by-wire/src/common.h"

REPLACE = [
    (" *   sem-lock    shared state behind a semaphore used as a lock (no owner, no inheritance)\n", ""),
    ("""/* The shared-state lock. The sem-lock bug swaps the mutex for a semaphore. */
static inline void state_lock(bbw_state_t *s)
{
    if (bug_is("sem-lock")) sem_wait(&s->sem);
    else pthread_mutex_lock(&s->mtx);
}

static inline void state_unlock(bbw_state_t *s)
{
    if (bug_is("sem-lock")) sem_post(&s->sem);
    else pthread_mutex_unlock(&s->mtx);
}
""", """/* The shared-state lock. */
static inline void state_lock(bbw_state_t *s)
{
    sem_wait(&s->sem);
}

static inline void state_unlock(bbw_state_t *s)
{
    sem_post(&s->sem);
}
"""),
]


def main() -> int:
    text = PATH.read_text()
    for old, new in REPLACE:
        if old not in text:
            print(f"error: {PATH} does not contain the expected code (already seeded?)", file=sys.stderr)
            return 1
        text = text.replace(old, new)
    PATH.write_text(text)
    print(f"seeded: {PATH.relative_to(PATH.parents[3])} now guards shared state with a semaphore")
    return 0


if __name__ == "__main__":
    sys.exit(main())
