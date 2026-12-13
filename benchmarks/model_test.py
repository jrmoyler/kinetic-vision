"""Reject unverified archives without network access."""
import io
import tarfile
import unittest

from engine.movenet import verified


class ModelPackage(unittest.TestCase):
    def test_invalid_packages(self):
        for name, reason in [(None,"Incomplete"), ("../model.json","Unexpected"),
                             ("model.json","hash mismatch")]:
            with self.subTest(name=name):
                buf = io.BytesIO()
                with tarfile.open(fileobj=buf, mode="w:gz") as archive:
                    if name:
                        archive.addfile(tarfile.TarInfo(name), io.BytesIO())
                with self.assertRaisesRegex(ValueError, reason):
                    verified(buf.getvalue())
