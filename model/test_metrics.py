"""Unit checks for the screening threshold. No images required."""

import numpy as np

from metrics import choose_threshold, rates_at


def test_high_sensitivity_prefers_specificity():
    y = np.array([0, 0, 0, 0, 1, 1, 1, 1])
    scores = np.array([0.1, 0.2, 0.3, 0.55, 0.4, 0.6, 0.7, 0.9])
    chosen = choose_threshold(y, scores, min_sensitivity=0.75)
    # 0.6 still catches 3 of 4 positives and none of the negatives.
    assert chosen["threshold"] == 0.6
    assert chosen["sensitivity"] == 0.75
    assert chosen["specificity"] == 1.0


def test_youden_when_there_are_no_positives():
    # Every threshold misses the sensitivity target when no positive exists.
    y = np.array([0, 0, 0])
    scores = np.array([0.2, 0.5, 0.7])
    chosen = choose_threshold(y, scores, min_sensitivity=0.85)
    assert "Youden" in chosen["rule"]
    rates = rates_at(y, scores, chosen["threshold"])
    assert rates["specificity"] == chosen["specificity"]


if __name__ == "__main__":
    test_high_sensitivity_prefers_specificity()
    test_youden_when_there_are_no_positives()
    print("metrics ok")
