import unittest
from tools import train
from tools import emulator


class ModelTest(unittest.TestCase):
    def test_folds(self):
        reports = train.report()
        self.assertEqual([r['tp']+r['tn'] for r in reports], [105, 90])
        for r in reports:
            self.assertEqual(len(r['predictions']), 122)
            self.assertEqual(sum(r[k] for k in ['tp','tn','fp','fn']), 122)
            self.assertNotEqual(r['train'], r['test'])
            self.assertEqual(len(r['model']['weights']), 5)

    def test_emulator(self):
        scores = emulator.fit()
        self.assertEqual(len(scores),3)
        self.assertEqual(sum(r['count'] for r in scores.values()),1260)
        self.assertAlmostEqual(scores['Akfadou']['mae'],81.44,places=2)
        self.assertAlmostEqual(scores['Yakouren']['mae'],210.15,places=2)
