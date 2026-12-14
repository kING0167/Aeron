<?php

namespace App\Modules\Catalog\Models;

use App\Services\PublicUploadStorage;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'category_id',
        'name',
        'slug',
        'brand',
        'description',
        'image_path',
        'model_3d_path',
        'is_device',
        'is_active',
    ];

    protected $appends = ['image_url', 'model_3d_url'];

    protected function casts(): array
    {
        return [
            'is_device' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    public function getImageUrlAttribute(): ?string
    {
        return PublicUploadStorage::url($this->image_path);
    }

    public function getModel3dUrlAttribute(): ?string
    {
        return PublicUploadStorage::url($this->model_3d_path);
    }
}
