"""Which money door is armed. A paid Stripe session only names its door.

This package does not charge a card and does not open Grok.
"""

from .engine import armed, session_door

__all__ = ["armed", "session_door"]
