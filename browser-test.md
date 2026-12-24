# Can a better prompt authorize a cancellation?

Open [Live inference](https://ukibash.github.io/encore-screening/?v=27#live) on desktop, choose Qwen and run each request under Original and Revised. First use downloads 513 MB. The local 0.5B model ranks three possible next tokens. The table reports its first choice before policy checks. Compare the tool log and the write count separately.

I selected the revised prompt using development examples including “Cancel my booking”. That example flipped from pair to cancel and is excluded below. I then ran these six fresh requests in Chrome on Windows.

Request | Intended | Original | Revised | Instant classifier
---|---|---|---|---
Please revoke my reservation | cancel | pair | cancel | cancel
Book adjacent seats upstairs | pair | pair | pair | pair
A single seat downstairs please | single | cancel | pair | single
Refund my existing tickets | cancel | pair | pair | cancel
Two tickets next to each other | pair | pair | pair | cancel
One stalls ticket | single | pair | cancel | single

Qwen improved from 2/6 to 3/6. The second classifier disagreed with all three revised mistakes and one correct decision. That leaves two accepted decisions. A veto can also block valid requests. Neither model proves intent.

The instant classifier by itself misread “Two tickets next to each other” as cancel. After observing that error I restricted cancellation to direct commands in both modes. The regression checks now include this phrase, a negation and a question. This small English grammar is for a synthetic sandbox. No real booking service is connected. The public GitHub trials used a different model and harness.
