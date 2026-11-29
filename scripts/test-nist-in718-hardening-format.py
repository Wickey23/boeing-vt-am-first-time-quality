"""Offline regression for the observed variable-width NIST curve format."""
import importlib.util
import pathlib
import unittest

spec=importlib.util.spec_from_file_location("fit", pathlib.Path(__file__).with_name("fit-nist-in718-hardening.py"))
fit=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fit)

class FormatTest(unittest.TestCase):
    def fixture(self):
        lines=["strain,stress,0.2_line,fittedline"]
        for i in range(501):
            e=i/10000
            s=200000*e if e<=.002 else 400+2000*(e-.002)
            row=[str(e),str(s)]
            if i<=40:
                row.append(str(200000*(e-.002)))
            if i<=20:
                row.append(str(200000*e))
            lines.append(",".join(row))
        return lines
    def fit(self,lines):
        return fit.fit_curve(("\n".join(lines)+"\n").encode(),200000,404.040404,496,.05)
    def test_optional_overlays_end_but_measurements_remain(self):
        r=self.fit(self.fixture())
        self.assertEqual(r["curveRows"],501)
        self.assertEqual(r["sourceOffsetRows"],41)
        self.assertLess(r["maxOffsetLineDifferenceMPa"],1e-8)
        self.assertGreater(r["hardeningSlopeMPa"],100)
    def test_required_column_missing(self):
        lines=self.fixture()
        lines[150]="0.0149"
        with self.assertRaisesRegex(ValueError,"row width"):
            self.fit(lines)
    def test_wrong_overlay(self):
        lines=self.fixture()
        lines[10]="0.0009,180,1000,180"
        with self.assertRaisesRegex(ValueError,"Offset line inconsistent"):
            self.fit(lines)

if __name__=="__main__":
    unittest.main()
