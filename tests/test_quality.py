import os
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from worker import render, render_settings, process_job
from test_worker import URL


class QualityTests(unittest.TestCase):
    def test_native_hd_with_explicit_cheaper_preview(self):
        with patch.dict(os.environ, {"ALEK_RENDER_PROFILE": "hd720"}):
            self.assertEqual(render_settings("16:9")["width"], 1280)
            self.assertEqual(render_settings("16:9")["height"], 704)
            self.assertEqual(render_settings("9:16")["width"], 704)
            self.assertEqual(render_settings("1:1")["height"], 960)
            self.assertEqual(render_settings("16:9")["steps"], 50)
        with patch.dict(os.environ, {"ALEK_RENDER_PROFILE": "preview480"}):
            self.assertEqual(render_settings("16:9")["width"], 832)
            self.assertEqual(render_settings("16:9")["steps"], 30)

    def test_render_sends_hd_frames_and_exports_exact_duration(self):
        generator = Mock()
        torch = types.SimpleNamespace(Generator=lambda **kw: generator)
        exporter = Mock()
        pipeline = Mock(return_value=types.SimpleNamespace(frames=[list(range(121))]))
        modules = {"torch": torch, "diffusers": types.ModuleType("diffusers"),
                   "diffusers.utils": types.SimpleNamespace(export_to_video=exporter)}
        with patch.dict(os.environ, {"ALEK_RENDER_PROFILE": "hd720"}), \
             patch.dict(sys.modules, modules), patch("worker.get_pipeline", return_value=pipeline):
            render("A graceful animated shepherd", 5, "16:9", 42, Path("example.mp4"))
        self.assertEqual(pipeline.call_args.kwargs["num_frames"], 121)
        self.assertEqual(pipeline.call_args.kwargs["width"], 1280)
        self.assertEqual(pipeline.call_args.kwargs["num_inference_steps"], 50)
        self.assertIn("flickering", pipeline.call_args.kwargs["negative_prompt"])
        self.assertEqual(len(exporter.call_args.args[0]), 120)
        self.assertEqual(exporter.call_args.kwargs["fps"], 24)
        self.assertEqual(exporter.call_args.kwargs["quality"], 9)

    def test_invalid_profile_cannot_use_gpu_or_upload(self):
        with patch.dict(os.environ, {"ALEK_ENABLE_GPU_INFERENCE": "true", "ALEK_RENDER_PROFILE": "unsupported"}), \
             patch("worker.render") as gpu, patch("worker.upload_video") as upload:
            result = process_job({"input": {"prompt": "A film scene", "upload_url": URL}})
        self.assertFalse(result["ok"])
        gpu.assert_not_called()
        upload.assert_not_called()


if __name__ == "__main__":
    unittest.main()
