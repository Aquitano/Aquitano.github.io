$(document).ready(function () {
    'use strict';

    $(window).on('load', function () {
        $('#preloader').delay(600).fadeOut();
    });

    var slider = $('#my-slider-1');
    if (slider.length) {
        slider.sliderPro({
            width: slider.data('slider-width'),
            height: slider.data('slider-height'),
            fade: true,
            arrows: true,
            buttons: false,
            waitForLayers: false,
            thumbnailPointer: false,
            touchSwipe: false,
            autoplay: true,
            autoScaleLayers: true,
        });
    }

    var pictures = $('.featuredPostSlider');
    if (pictures.length) {
        pictures.slick({
            slidesToShow: 1,
            slidesToScroll: 1,
            arrows: false,
            fade: true,
            autoplay: false,
            adaptiveHeight: true,
        });
    }

    $(window).on('scroll', function () {
        if ($(this).scrollTop() > 100) $('#back-to-top').fadeIn();
        else $('#back-to-top').fadeOut();
    });

    $('#back-to-top').on('click', function (e) {
        e.preventDefault();
        $('body,html').animate({ scrollTop: 0 }, 'slow');
    });
});
